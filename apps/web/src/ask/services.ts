/**
 * The real Ask call: Firebase AI Logic, PREFER_ON_DEVICE (or PREFER_IN_CLOUD for the fallback),
 * recorded and routing-checked. A new model (and on-device session) per call: a hung session is
 * never reused.
 */
import { createAskModel, DEFAULT_MODELS } from "../ai/hybrid";
import { recordedCall } from "../ai/record";
import { modeFor } from "../ai/routing";
import type { FirebaseServices } from "../firebase/app";
import type { AskCall } from "./pipeline";

export function createAskCall(fb: FirebaseServices, step: "ask" | "askFallback" = "ask"): AskCall {
  return async (system, prompt, schema, signal) => {
    const model = createAskModel(
      fb.ai,
      system,
      schema,
      DEFAULT_MODELS.askCloud,
      modeFor(step),
      signal,
    );
    const { value, record } = await recordedCall(
      { step, mode: modeFor(step), modelName: DEFAULT_MODELS.askCloud },
      async () => {
        const r = await model.generateContent(prompt, { signal });
        return { value: r.response.text(), inferenceSource: r.response.inferenceSource };
      },
    );
    return { text: value, ranOn: record.ranOn, latencyMs: record.latencyMs };
  };
}
