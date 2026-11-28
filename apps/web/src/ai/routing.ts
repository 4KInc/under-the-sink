/**
 * Under the Sink's routing table. One entry per model call; the safety core (plain code) doesn't
 * call a model and isn't listed.
 */
export type InferenceModeName =
  "ONLY_ON_DEVICE" | "PREFER_ON_DEVICE" | "ONLY_IN_CLOUD" | "PREFER_IN_CLOUD";
export type StepId = "scan" | "ask" | "askFallback";
export type RanOn = "device" | "cloud" | "unknown";

export const ROUTES: Readonly<
  Record<StepId, { readonly mode: InferenceModeName; readonly cloud: boolean }>
> = {
  /** Scan: front + back photos → label record. Once per product. */
  scan: { mode: "ONLY_IN_CLOUD", cloud: true },
  /** Ask: question + saved records (text) → structured understanding (no free text). */
  ask: { mode: "PREFER_ON_DEVICE", cloud: true },
  /** Ask again in the cloud after an on-device call hung (online, kill switch on). Labelled. */
  askFallback: { mode: "PREFER_IN_CLOUD", cloud: true },
};

export function modeFor(step: StepId): InferenceModeName {
  return ROUTES[step].mode;
}

/** Where a call actually ran, from the SDK's response.inferenceSource ("on_device" | "in_cloud"). */
export function resolveRanOn(mode: InferenceModeName, inferenceSource: string | undefined): RanOn {
  if (inferenceSource === "on_device") return "device";
  if (inferenceSource === "in_cloud") return "cloud";
  if (mode === "ONLY_ON_DEVICE") return "device";
  if (mode === "ONLY_IN_CLOUD") return "cloud";
  return "unknown";
}

export interface ModelCallRecord {
  readonly step: StepId;
  readonly mode: InferenceModeName;
  readonly ranOn: RanOn;
  readonly latencyMs: number;
  readonly modelName: string;
}

export class RoutingViolationError extends Error {
  constructor(readonly record: ModelCallRecord) {
    super(`Step ${record.step} ran on ${record.ranOn}, which its route doesn't allow.`);
    this.name = "RoutingViolationError";
  }
}

/** Fail closed: an ONLY_ON_DEVICE step must never have run in the cloud, and vice versa. */
export function assertRoutingInvariant(r: ModelCallRecord): void {
  if (r.mode === "ONLY_ON_DEVICE" && r.ranOn === "cloud") throw new RoutingViolationError(r);
  if (r.mode === "ONLY_IN_CLOUD" && r.ranOn === "device") throw new RoutingViolationError(r);
}
