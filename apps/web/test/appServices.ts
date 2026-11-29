import { composeAnswer, type LabelRecord, type ScannedLabel } from "@sink/core";
import { vi } from "vitest";
import type { Services } from "../src/app";
import type { DeviceAiState } from "../src/ai/availability";
import { STORAGE_KEY } from "../src/shelf/store";
import { US_SHELF } from "../../../packages/sink-core/test/fixtures";

export function memoryStorage(seed: LabelRecord[] = []) {
  const m = new Map<string, string>();
  if (seed.length)
    m.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 2,
        items: seed.map((record) => ({
          record,
          front: null,
          backs: [`${record.id}-back.jpg`],
          sample: true,
        })),
      }),
    );
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

export function services(over: Partial<Services> = {}, seed: LabelRecord[] = []): Services {
  let listener: ((s: DeviceAiState) => void) | null = null;
  return {
    ask: vi.fn(async (q: string, shelf: readonly LabelRecord[]) => ({
      answer: composeAnswer(q, shelf, null, "on_device"),
      path: "core-only" as const,
      latencyMs: 1,
      ranOn: "none" as const,
      modelProblem: "no-model" as const,
      problemDetail: null,
      deviceProblem: null,
      model: null,
    })),
    scan: vi.fn(async () => US_SHELF[0] as unknown as ScannedLabel),
    device: {
      subscribe: (l) => {
        listener = l;
        l({ kind: "downloadable" });
        return () => (listener = null);
      },
      download: vi.fn(async () => listener?.({ kind: "downloading", progress: 0.5 })),
    },
    loadSamples: vi.fn(async () => []),
    storage: memoryStorage(seed),
    voice: {
      voices: () => [
        { lang: "en-US", local: true, name: "en" },
        { lang: "es-ES", local: true, name: "es" },
        { lang: "nl-NL", local: true, name: "nl" },
      ],
      onChange: () => () => undefined,
      speak: vi.fn(),
      stop: vi.fn(),
    },
    ...over,
  };
}
