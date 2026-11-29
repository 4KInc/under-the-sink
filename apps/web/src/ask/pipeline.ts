/**
 * Ask: one model call that returns structured understanding only (intent, products, chemicals,
 * exposure, language; no free text), then the safety core builds every word of the answer.
 * Where the model call runs (Panel's proven routing, copied):
 *   on-device AI ready      → on the device (works offline; the kill switch doesn't apply)
 *   on-device call hangs    → thrown away; online + kill switch on + not device-only: the same
 *                             question in the cloud, labelled "Answered online"
 *   no on-device AI, online → in the cloud behind the kill switch, labelled
 *   otherwise / any failure → no model at all: the safety core answers from plain code
 * First aid ("my kid got it on…") skips the model entirely: plain code answers at once.
 * Invalid JSON or products that don't resolve → the plain-code keyword understanding (logged).
 * The verdict never depends on the model, so there is always an answer.
 */
import {
  ASK_SYSTEM,
  askPrompt,
  askSchema,
  composeAnswer,
  isFirstAid,
  parseUnderstanding,
  type AskAnswer,
  type LabelRecord,
  type ModelUnderstanding,
} from "@sink/core";
import type { RanOn } from "../ai/routing";

export interface CallResult {
  readonly text: string;
  readonly ranOn: RanOn;
  readonly latencyMs: number;
}

export type AskCall = (
  system: string,
  prompt: string,
  schema: object,
  signal: AbortSignal,
) => Promise<CallResult>;

export interface AskEnv {
  readonly call: AskCall;
  /** The same call PREFER_IN_CLOUD, only after an on-device call hung or failed. */
  readonly cloudCall?: AskCall;
  deviceReady(): boolean;
  /** "Only answer on this device": no cloud, ever. */
  deviceOnly?(): boolean;
  online(): boolean;
  cloudEnabled(): Promise<boolean>;
}

export const DEVICE_CALL_MS = 10_000;
export const CLOUD_CALL_MS = 20_000;

/**
 * device | cloud | cloud-after-stall | core-only (plain-code answer: no model) | first-aid (someone
 * may be hurt: answered at once from plain code, the model never waited for).
 */
export type AskPath =
  "device" | "cloud" | "cloud-after-stall" | "core-only" | "first-aid" | "warming";

/** An answer from plain code alone (the same safety core), with no model call. */
export function plainAnswer(
  question: string,
  shelf: readonly LabelRecord[],
  path: "first-aid" | "warming",
  selected: readonly string[] = [],
): AskResult {
  return {
    answer: composeAnswer(question, shelf, null, "on_device", selected),
    path,
    latencyMs: 0,
    ranOn: "none",
    modelProblem: null,
    problemDetail: null,
    deviceProblem: null,
    model: null,
  };
}

export interface AskResult {
  readonly answer: AskAnswer;
  readonly path: AskPath;
  /** Model time, including a call that hung before the fallback. */
  readonly latencyMs: number;
  readonly ranOn: RanOn | "none";
  /** Why the model's output wasn't used, if it wasn't (the keyword path answered instead). */
  readonly modelProblem: "timeout" | "error" | "invalid" | "unresolved" | "no-model" | null;
  /** Detail for "invalid" (which field), for the log. */
  readonly problemDetail: string | null;
  /** Why the on-device call failed, when it did (even if the cloud then answered). */
  readonly deviceProblem: string | null;
  /** The model's understanding as validated (null if none). */
  readonly model: ModelUnderstanding | null;
}

class Timeout extends Error {}

async function withTimeout(
  call: AskCall,
  prompt: string,
  schema: object,
  ms: number,
): Promise<CallResult> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      call(ASK_SYSTEM, prompt, schema, abort.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          // Settle as a timeout first, then abort: the aborted call's own rejection loses the race.
          reject(new Timeout());
          abort.abort();
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function parse(text: string, shelf: readonly LabelRecord[]) {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { ok: false as const, problem: "not JSON" };
  }
  return parseUnderstanding(raw, shelf);
}

export async function askSink(
  question: string,
  shelf: readonly LabelRecord[],
  env: AskEnv,
  limits: { deviceMs?: number; cloudMs?: number; now?: () => number } = {},
  /** Shelf ids the person selected: they settle a name the words can't tell apart. */
  selected: readonly string[] = [],
): Promise<AskResult> {
  const now = limits.now ?? (() => performance.now());
  // First aid never waits for a model: the emergency line, the named products' printed first aid
  // (or "Which product was it?") all come from plain code.
  if (isFirstAid(question)) return plainAnswer(question, shelf, "first-aid", selected);
  const prompt = askPrompt(question, shelf);
  const schema = askSchema(shelf);
  const t0 = now();
  const cloudAllowed = async () =>
    !(env.deviceOnly?.() ?? false) && env.online() && (await env.cloudEnabled().catch(() => false));

  let problem: AskResult["modelProblem"] = null;
  let result: CallResult | null = null;
  let path: AskPath = "core-only";
  let deviceProblem: string | null = null;

  if (env.deviceReady()) {
    try {
      result = await withTimeout(env.call, prompt, schema, limits.deviceMs ?? DEVICE_CALL_MS);
      path = "device";
    } catch (e) {
      problem = e instanceof Timeout ? "timeout" : "error";
      deviceProblem = e instanceof Timeout ? "timeout" : e instanceof Error ? e.message : String(e);
      if (env.cloudCall && (await cloudAllowed())) {
        try {
          result = await withTimeout(
            env.cloudCall,
            prompt,
            schema,
            limits.cloudMs ?? CLOUD_CALL_MS,
          );
          path = "cloud-after-stall";
        } catch (e2) {
          problem = e2 instanceof Timeout ? "timeout" : "error";
        }
      }
    }
  } else if (await cloudAllowed()) {
    try {
      result = await withTimeout(
        env.cloudCall ?? env.call,
        prompt,
        schema,
        limits.cloudMs ?? CLOUD_CALL_MS,
      );
      path = "cloud";
    } catch (e) {
      problem = e instanceof Timeout ? "timeout" : "error";
    }
  } else {
    problem = "no-model";
  }

  const latencyMs = Math.round(now() - t0);
  const parsed = result ? parse(result.text, shelf) : null;
  const model = parsed?.ok ? parsed.value : null;
  let detail: string | null = null;
  if (parsed && !parsed.ok) {
    problem = parsed.problem === "unresolved" ? "unresolved" : "invalid";
    detail = parsed.problem;
  }
  if (!model) path = "core-only";
  else problem = null;
  // Logged locally only (no analytics): the keyword path answered instead of the model.
  if (problem)
    console.warn(`[sink] ask: keyword fallback (${problem}${detail ? `: ${detail}` : ""})`);
  const source = path === "cloud" || path === "cloud-after-stall" ? "in_cloud" : "on_device";
  return {
    answer: composeAnswer(question, shelf, model, source, selected),
    path,
    latencyMs,
    ranOn: model && result ? result.ranOn : "none",
    modelProblem: problem,
    problemDetail: detail,
    deviceProblem,
    model,
  };
}
