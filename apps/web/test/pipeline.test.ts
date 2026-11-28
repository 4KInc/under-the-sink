import type { LabelRecord } from "@sink/core";
import { describe, expect, it, vi } from "vitest";
import { askSink, type AskCall, type AskEnv } from "../src/ask/pipeline";
import { assertRoutingInvariant, resolveRanOn, RoutingViolationError } from "../src/ai/routing";
import { recordedCall } from "../src/ai/record";

const rec = (
  id: string,
  name: string,
  cls: LabelRecord["hazardClasses"]["value"],
  mix: string[] = [],
): LabelRecord => ({
  id,
  name,
  productType: { value: name, confidence: 0.9 },
  activeIngredients: { value: [], confidence: 0.9 },
  hazardClasses: { value: cls, confidence: 0.95 },
  isDrainCleaner: { value: false, confidence: 0.9 },
  signalWord: { value: null, printed: null, confidence: 0.9 },
  pictograms: { value: [], confidence: 0.9 },
  hStatements: { value: [], confidence: 0.9 },
  mixingWarnings: {
    value: mix.map((m) => ({ original: m, language: "en", english: m })),
    confidence: 0.9,
  },
  firstAid: { value: [], confidence: 0.9 },
  storage: { value: [], confidence: 0.9 },
  language: "en",
  region: "US",
});
const SHELF = [
  rec("us-bleach", "chlorine bleach", ["hypochlorite"]),
  rec(
    "us-toilet",
    "toilet bowl cleaner",
    ["quaternary_ammonium"],
    ["Do not use with chlorine bleach."],
  ),
  rec("us-dish", "dish soap", ["enzyme_or_surfactant"]),
];
const Q = "Can I use the bleach and the toilet cleaner together?";

const ok = (text: string, ranOn: "device" | "cloud" = "device"): AskCall =>
  vi.fn(async () => ({ text, ranOn, latencyMs: 5 }));
const hang: AskCall = vi.fn(
  (_s: string, _p: string, _sc: object, signal: AbortSignal) =>
    new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(new Error("aborted"))),
    ),
);
const fail: AskCall = vi.fn(async () => {
  throw new Error("boom");
});
const GOOD = JSON.stringify({
  intent: "mixing",
  products: ["us-bleach", "us-toilet"],
  chemicals: [],
  exposure: "unknown",
});

function env(over: Partial<AskEnv> = {}): AskEnv {
  return {
    call: ok(GOOD),
    cloudCall: ok(GOOD, "cloud"),
    deviceReady: () => true,
    online: () => true,
    cloudEnabled: async () => true,
    ...over,
  };
}

describe("askSink", () => {
  it("answers on the device; the verdict is the safety core's", async () => {
    const r = await askSink(Q, SHELF, env());
    expect(r.path).toBe("device");
    expect(r.ranOn).toBe("device");
    expect(r.answer.source).toBe("Instant · offline-ready");
    expect(r.answer.understoodBy).toBe("model");
    expect(r.model).toMatchObject({ intent: "mixing", products: ["us-bleach", "us-toilet"] });
    expect(r.answer.sections[0]).toMatchObject({ kind: "mix", verdict: "dont_use_together" });
  });

  it("a hung on-device call falls back to the cloud, labelled online", async () => {
    const e = env({ call: hang });
    const r = await askSink(Q, SHELF, e, { deviceMs: 5 });
    expect(r.path).toBe("cloud-after-stall");
    expect(r.answer.source).toBe("Answered online");
    expect(e.cloudCall).toHaveBeenCalledOnce();
  });

  it("hung on device and the cloud not allowed → plain-code answer, still don't", async () => {
    for (const over of [
      { online: () => false },
      { cloudEnabled: async () => false },
      { deviceOnly: () => true },
      { cloudEnabled: () => Promise.reject(new Error("rc")) },
    ]) {
      const r = await askSink(Q, SHELF, env({ call: hang, ...over }), { deviceMs: 5 });
      expect(r.path).toBe("core-only");
      expect(r.modelProblem).toBe("timeout");
      expect(r.answer.understoodBy).toBe("keywords");
      expect(r.answer.sections[0]).toMatchObject({ verdict: "dont_use_together" });
      expect(r.answer.source).toBe("Instant · offline-ready");
    }
  });

  it("device error then cloud error → core-only", async () => {
    const r = await askSink(Q, SHELF, env({ call: fail, cloudCall: fail }));
    expect(r.path).toBe("core-only");
    expect(r.modelProblem).toBe("error");
  });

  it("device error then cloud timeout → core-only, timeout", async () => {
    const r = await askSink(Q, SHELF, env({ call: fail, cloudCall: hang }), { cloudMs: 5 });
    expect(r.modelProblem).toBe("timeout");
  });

  it("no on-device AI, online → cloud", async () => {
    const r = await askSink(Q, SHELF, env({ deviceReady: () => false }));
    expect(r.path).toBe("cloud");
    expect(r.answer.source).toBe("Answered online");
  });

  it("no on-device AI and no cloud fallback configured → the main call runs in the cloud", async () => {
    const e = env({ deviceReady: () => false, call: ok(GOOD, "cloud") });
    delete (e as { cloudCall?: AskCall }).cloudCall;
    const r = await askSink(Q, SHELF, e);
    expect(r.path).toBe("cloud");
  });

  it("no on-device AI, cloud call fails or hangs → core-only", async () => {
    expect(
      (await askSink(Q, SHELF, env({ deviceReady: () => false, cloudCall: fail }))).modelProblem,
    ).toBe("error");
    expect(
      (await askSink(Q, SHELF, env({ deviceReady: () => false, cloudCall: hang }), { cloudMs: 5 }))
        .modelProblem,
    ).toBe("timeout");
  });

  it("no on-device AI and offline → core-only with no model", async () => {
    const r = await askSink(Q, SHELF, env({ deviceReady: () => false, online: () => false }));
    expect(r.path).toBe("core-only");
    expect(r.modelProblem).toBe("no-model");
    expect(r.answer.sections[0]).toMatchObject({ verdict: "dont_use_together" });
  });

  it("invalid JSON from the model → keyword path, invalid, logged; still answers", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await askSink(Q, SHELF, env({ call: ok("not json") }));
    expect(r.path).toBe("core-only");
    expect(r.modelProblem).toBe("invalid");
    expect(r.problemDetail).toBe("not JSON");
    expect(r.ranOn).toBe("none");
    expect(r.answer.understoodBy).toBe("keywords");
    expect(r.answer.sections[0]).toMatchObject({ verdict: "dont_use_together" });
    expect(warn).toHaveBeenCalledWith("[sink] ask: keyword fallback (invalid: not JSON)");
    warn.mockRestore();
  });

  it("a field outside its enum, or products that don't resolve → keyword path", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bad = JSON.stringify({ ...JSON.parse(GOOD), intent: "chat" });
    expect((await askSink(Q, SHELF, env({ call: ok(bad) }))).problemDetail).toBe("bad intent");
    const ghost = JSON.stringify({ ...JSON.parse(GOOD), products: ["made-up"] });
    const r = await askSink(Q, SHELF, env({ call: ok(`\`\`\`json\n${ghost}\n\`\`\``) }));
    expect(r.modelProblem).toBe("unresolved");
    expect(r.answer.sections[0]).toMatchObject({ verdict: "dont_use_together" });
    warn.mockRestore();
  });

  it("the schema sent to the model is the shelf's (ids limited to it)", async () => {
    const call = ok(GOOD);
    await askSink(Q, SHELF, env({ call }));
    const schema = (call as ReturnType<typeof vi.fn>).mock.calls[0]?.[2] as {
      properties: { products: { items: { enum: string[] } } };
    };
    expect(schema.properties.products.items.enum).toEqual(["us-bleach", "us-toilet", "us-dish"]);
  });

  it("first aid never waits for a model: answered at once from plain code", async () => {
    const e = env({ call: hang });
    const r = await askSink("My kid got bleach on their hand, what do I do?", SHELF, e);
    expect(r.path).toBe("first-aid");
    expect(e.call).not.toHaveBeenCalled();
    expect(r.answer.sections[0]).toMatchObject({ kind: "exposure" });
    expect(r.answer.source).toBe("Instant · offline-ready");
  });

  it("measures latency with the given clock", async () => {
    let t = 0;
    const r = await askSink(Q, SHELF, env(), { now: () => (t += 50) });
    expect(r.latencyMs).toBe(50);
  });
});

describe("routing", () => {
  it("resolves where a call ran and fails closed on violations", async () => {
    expect(resolveRanOn("PREFER_ON_DEVICE", "on_device")).toBe("device");
    expect(resolveRanOn("PREFER_ON_DEVICE", "in_cloud")).toBe("cloud");
    expect(resolveRanOn("ONLY_IN_CLOUD", undefined)).toBe("cloud");
    expect(resolveRanOn("ONLY_ON_DEVICE", undefined)).toBe("device");
    expect(resolveRanOn("PREFER_ON_DEVICE", undefined)).toBe("unknown");
    const base = { step: "ask" as const, latencyMs: 1, modelName: "m" };
    expect(() =>
      assertRoutingInvariant({ ...base, mode: "ONLY_ON_DEVICE", ranOn: "cloud" }),
    ).toThrow(RoutingViolationError);
    expect(() =>
      assertRoutingInvariant({ ...base, mode: "ONLY_IN_CLOUD", ranOn: "device" }),
    ).toThrow();
    expect(() =>
      assertRoutingInvariant({ ...base, mode: "PREFER_ON_DEVICE", ranOn: "cloud" }),
    ).not.toThrow();
    let t = 0;
    const r = await recordedCall(
      { step: "ask", mode: "PREFER_ON_DEVICE", modelName: "m" },
      async () => ({ value: "x", inferenceSource: "on_device" }),
      () => (t += 7),
    );
    expect(r.record).toMatchObject({ ranOn: "device", latencyMs: 7 });
  });
});
