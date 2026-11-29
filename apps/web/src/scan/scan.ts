/**
 * Add a product: front + back photos → the cloud model reads the label once (ONLY_IN_CLOUD, App
 * Check, behind the sink_cloud_enabled kill switch) → a LabelRecord saved on this device.
 */
import { fromRawLabel, LABEL_PROMPT, LABEL_SCHEMA, type ScannedLabel } from "@sink/core";
import { createScanModel } from "../ai/hybrid";
import { recordedCall } from "../ai/record";
import { modeFor } from "../ai/routing";
import type { RemoteSettings } from "../ai/remote";
import type { FirebaseServices } from "../firebase/app";

/** Why reading failed; the Add screen words it in the screen language. */
export type ScanProblem = "offline" | "paused" | "failed";

export class ScanError extends Error {
  constructor(
    readonly problem: ScanProblem,
    message: string,
  ) {
    super(message);
  }
}

const LONG_EDGE = 2560;

async function jpeg(file: Blob, longEdge: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, longEdge / Math.max(bmp.width, bmp.height));
  const canvas = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.convertToBlob({ type: "image/jpeg", quality });
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** A small front photo for the shelf list (kept on this device). */
export async function thumbnail(file: Blob): Promise<string> {
  return `data:image/jpeg;base64,${await base64(await jpeg(file, 360, 0.75))}`;
}

/** The back label, big enough to read next to a quoted line (kept on this device). */
export async function labelPhoto(file: Blob): Promise<string> {
  return `data:image/jpeg;base64,${await base64(await jpeg(file, 1400, 0.7))}`;
}

export function createScanner(fb: FirebaseServices, remote: RemoteSettings) {
  return async function scan(photos: readonly Blob[], id: string): Promise<ScannedLabel> {
    if (!navigator.onLine)
      throw new ScanError(
        "offline",
        "Reading a label needs the internet. Try again when you're online.",
      );
    if (!(await remote.cloudEnabled().catch(() => false)))
      throw new ScanError("paused", "Reading labels is paused right now. Try again later.");
    const images = await Promise.all(
      photos.map(async (p) => base64(await jpeg(p, LONG_EDGE, 0.9))),
    );
    const model = createScanModel(fb.ai, LABEL_SCHEMA);
    const parts = [
      { type: "text" as const, text: LABEL_PROMPT },
      ...images.flatMap((data, i) => [
        { type: "text" as const, text: `Photo ${i + 1} of ${images.length}:` },
        { type: "inlineData" as const, inlineData: { mimeType: "image/jpeg", data } },
      ]),
    ];
    try {
      const { value } = await recordedCall(
        { step: "scan", mode: modeFor("scan"), modelName: "scan" },
        async () => {
          const r = await model.generateContent(parts, { timeout: 180_000 });
          return { value: r.response.text(), inferenceSource: r.response.inferenceSource };
        },
      );
      return fromRawLabel(JSON.parse(value.replace(/^```(?:json)?\s*|\s*```$/g, "")), id);
    } catch {
      throw new ScanError(
        "failed",
        "I couldn't read that label. Try again with the back label flat and in focus.",
      );
    }
  };
}
