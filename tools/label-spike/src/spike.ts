/**
 * S1 label spike page. Exposes window.spike.scan(product) for run.mjs: loads the product's photos,
 * downsizes them, and asks the cloud (ONLY_IN_CLOUD, App Check, kill switch first) to read the
 * label into a LabelRecord. Same Firebase pattern the app will use (copied from Panel).
 */
import { fromRawLabel, LABEL_PROMPT, LABEL_SCHEMA, type ScannedLabel } from "@sink/core";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";
import { initializeApp } from "firebase/app";
import { CustomProvider, initializeAppCheck } from "firebase/app-check";
import { fetchAndActivate, getBoolean, getRemoteConfig } from "firebase/remote-config";
import { firebaseConfig } from "../../../apps/web/src/firebase/config";

declare global {
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
  interface Window {
    spike: { scan: typeof scan; ready: Promise<Ready> };
  }
}

interface Product {
  id: string;
  name: string;
  /** Absolute paths on disk. */
  photos: string[];
}

interface Ready {
  appCheck: "debug" | "missing-debug-token";
  cloudEnabled: boolean;
}

const MODEL = new URLSearchParams(location.search).get("model") ?? "gemini-3.8-flash";
const LONG_EDGE = Number(new URLSearchParams(location.search).get("edge") ?? 2560);

const app = initializeApp(firebaseConfig);
const token = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN?.trim();
let appCheck: Ready["appCheck"] = "missing-debug-token";
if (token) {
  globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = token;
  initializeAppCheck(app, {
    provider: new CustomProvider({
      getToken: () => Promise.reject(new Error("Debug mode: the debug token is used instead.")),
    }),
    isTokenAutoRefreshEnabled: false,
  });
  appCheck = "debug";
}
const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true });

async function cloudEnabled(): Promise<boolean> {
  const rc = getRemoteConfig(app);
  rc.defaultConfig = { sink_cloud_enabled: true };
  rc.settings.minimumFetchIntervalMillis = 0;
  await fetchAndActivate(rc).catch(() => false);
  return getBoolean(rc, "sink_cloud_enabled");
}

const ready: Promise<Ready> = cloudEnabled().then((c) => ({ appCheck, cloudEnabled: c }));

async function toJpegBase64(path: string): Promise<{ data: string; w: number; h: number }> {
  const blob = await (await fetch(`/@fs${path}`)).blob();
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, LONG_EDGE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, w, h);
  const out = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  const bytes = new Uint8Array(await out.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return { data: btoa(bin), w, h };
}

export interface ScanResult {
  id: string;
  model: string;
  latencyMs: number;
  inferenceSource: string | undefined;
  usage: unknown;
  raw: unknown;
  record: ScannedLabel | null;
  error: string | null;
}

async function scan(p: Product): Promise<ScanResult> {
  const r = await ready;
  const base = { id: p.id, model: MODEL, inferenceSource: undefined, usage: null, raw: null };
  if (!r.cloudEnabled) {
    return { ...base, latencyMs: 0, record: null, error: "kill switch off (sink_cloud_enabled)" };
  }
  const images = await Promise.all(p.photos.map(toJpegBase64));
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model: MODEL,
      generationConfig: {
        responseMimeType: "application/json",
        responseJsonSchema: LABEL_SCHEMA as unknown as Record<string, unknown>,
        temperature: 0,
      },
    },
  });
  const parts = [
    { type: "text" as const, text: LABEL_PROMPT },
    ...images.flatMap((img, i) => [
      { type: "text" as const, text: `Photo ${i + 1} of ${images.length}:` },
      { type: "inlineData" as const, inlineData: { mimeType: "image/jpeg", data: img.data } },
    ]),
  ];
  const t0 = performance.now();
  try {
    const res = await model.generateContent(parts, { timeout: 180_000 });
    const latencyMs = Math.round(performance.now() - t0);
    const text = res.response.text().replace(/^```(?:json)?\s*|\s*```$/g, "");
    const raw: unknown = JSON.parse(text);
    return {
      ...base,
      latencyMs,
      inferenceSource: res.response.inferenceSource,
      usage: res.response.usageMetadata ?? null,
      raw,
      record: fromRawLabel(raw, p.id),
      error: null,
    };
  } catch (e) {
    return {
      ...base,
      latencyMs: Math.round(performance.now() - t0),
      record: null,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

window.spike = { scan, ready };
void ready.then((r) => {
  const el = document.getElementById("status");
  if (el) el.textContent = JSON.stringify(r);
});
