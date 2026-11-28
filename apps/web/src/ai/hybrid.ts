/**
 * ALL Firebase AI Logic model construction lives here (routing.ts is the table).
 *
 *   scanModel  Scan  ONLY_IN_CLOUD     photos → label record (JSON)
 *   askModel   Ask   PREFER_ON_DEVICE  question + records (text) → intent, products, chemicals, exposure, language;
 *                                      cloud only when on-device AI is missing or hung, labelled
 *
 * ⚠️ SDK behaviour (copied from Panel, firebase 13.4.0): getGenerativeModel only attaches its
 * on-device adapter if `window.LanguageModel` exists at construction time.
 */
import { getGenerativeModel, InferenceMode, type AI, type GenerativeModel } from "firebase/ai";
import { DEVICE_LANGUAGE_OPTIONS } from "./deviceOptions";
import { modeFor, type InferenceModeName } from "./routing";

export const DEFAULT_MODELS = { scan: "gemini-3.8-flash", askCloud: "gemini-3.8-flash" } as const;

const SDK_MODE: Readonly<Record<InferenceModeName, InferenceMode>> = {
  ONLY_ON_DEVICE: InferenceMode.ONLY_ON_DEVICE,
  PREFER_ON_DEVICE: InferenceMode.PREFER_ON_DEVICE,
  ONLY_IN_CLOUD: InferenceMode.ONLY_IN_CLOUD,
  PREFER_IN_CLOUD: InferenceMode.PREFER_IN_CLOUD,
};

export function promptApiPresent(): boolean {
  const w = (typeof window === "undefined" ? globalThis : window) as { LanguageModel?: unknown };
  return Boolean(w.LanguageModel);
}

export function createScanModel(ai: AI, schema: object, model: string = DEFAULT_MODELS.scan) {
  return getGenerativeModel(ai, {
    mode: SDK_MODE[modeFor("scan")],
    inCloudParams: {
      model,
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: schema as Record<string, unknown>,
        temperature: 0,
      },
    },
  });
}

/**
 * Ask: the JSON schema on both sides (responseConstraint on the device, responseJsonSchema in the
 * cloud). `signal` goes into the on-device create and prompt options so a hung prompt doesn't keep
 * the model busy for the next one (a Panel lesson).
 */
export function createAskModel(
  ai: AI,
  system: string,
  schema: object,
  model: string = DEFAULT_MODELS.askCloud,
  mode: InferenceModeName = modeFor("ask"),
  signal?: AbortSignal,
): GenerativeModel {
  const stop = signal ? { signal } : {};
  return getGenerativeModel(ai, {
    mode: SDK_MODE[mode],
    inCloudParams: {
      model,
      systemInstruction: system,
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: schema as Record<string, unknown>,
        temperature: 0,
      },
    },
    ...(promptApiPresent()
      ? {
          onDeviceParams: {
            createOptions: {
              ...DEVICE_LANGUAGE_OPTIONS,
              initialPrompts: [
                { role: "system" as const, content: [{ type: "text" as const, value: system }] },
              ],
              ...stop,
            },
            promptOptions: { responseConstraint: schema as Record<string, unknown>, ...stop },
          },
        }
      : {}),
  });
}
