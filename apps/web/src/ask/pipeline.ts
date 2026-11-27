/**
 * Ask: one model call (pick products + one sentence), then the safety core builds the answer.
 * Where the model call runs (Panel's proven routing, copied):
 *   on-device AI ready      → on the device (works offline; the kill switch doesn't apply)
 *   on-device call hangs    → thrown away; online + kill switch on + not device-only: the same
 *                             question in the cloud, labelled "Answered online"
 *   no on-device AI, online → in the cloud behind the kill switch, labelled
 *   otherwise / any failure → no model at all: the safety core answers from plain code
 * The verdict never depends on the model, so there is always an answer.
 */
import {
  ASK_SCHEMA,
  ASK_SYSTEM,
  askPrompt,
  composeAnswer,
  parsePick,
  type AskAnswer,
  type LabelRecord,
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

/** device | cloud | cloud-after-stall | core-only (no model text; plain-code answer). */
export type AskPath = "device" | "cloud" | "cloud-after-stall" | "core-only";

export interface AskResult {
  readonly answer: AskAnswer;
  readonly path: AskPath;
  /** Model time, including a call that hung before the fallback. */
  readonly latencyMs: number;
  readonly ranOn: RanOn | "none";
  /** Why the model's output wasn't used, if it wasn't. */
  readonly modelProblem: "timeout" | "error" | "invalid" | "no-model" | null;
}

class Timeout extends Error {}

async function withTimeout(call: AskCall, prompt: string, ms: number): Promise<CallResult> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      call(ASK_SYSTEM, prompt, ASK_SCHEMA, abort.signal),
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
  try {
    const raw: unknown = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    return parsePick(raw, shelf);
  } catch {
    return null;
  }
}

export async function askSink(
  question: string,
  shelf: readonly LabelRecord[],
  env: AskEnv,
  limits: { deviceMs?: number; cloudMs?: number; now?: () => number } = {},
): Promise<AskResult> {
  const now = limits.now ?? (() => performance.now());
  const prompt = askPrompt(question, shelf);
  const t0 = now();
  const cloudAllowed = async () =>
    !(env.deviceOnly?.() ?? false) && env.online() && (await env.cloudEnabled().catch(() => false));

  let problem: AskResult["modelProblem"] = null;
  let result: CallResult | null = null;
  let path: AskPath = "core-only";

  if (env.deviceReady()) {
    try {
      result = await withTimeout(env.call, prompt, limits.deviceMs ?? DEVICE_CALL_MS);
      path = "device";
    } catch (e) {
      problem = e instanceof Timeout ? "timeout" : "error";
      if (env.cloudCall && (await cloudAllowed())) {
        try {
          result = await withTimeout(env.cloudCall, prompt, limits.cloudMs ?? CLOUD_CALL_MS);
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
  const pick = result ? parse(result.text, shelf) : null;
  if (result && !pick) problem = "invalid";
  if (!pick) path = "core-only";
  else problem = null;
  const source = path === "cloud" || path === "cloud-after-stall" ? "in_cloud" : "on_device";
  return {
    answer: composeAnswer(question, shelf, pick, source),
    path,
    latencyMs,
    ranOn: pick && result ? result.ranOn : "none",
    modelProblem: problem,
  };
}
