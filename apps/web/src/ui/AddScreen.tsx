import type { ScannedLabel } from "@sink/core";
import { useState } from "preact/hooks";

type Phase = { kind: "pick" } | { kind: "reading" } | { kind: "error"; message: string };

export function AddScreen({
  scan,
  onAdded,
  onCancel,
  photos,
}: {
  scan: (photos: Blob[], id: string) => Promise<ScannedLabel>;
  onAdded: (r: ScannedLabel, front: string | null, back: string | null) => void;
  onCancel: () => void;
  photos: (front: Blob, back: Blob) => Promise<{ front: string | null; back: string | null }>;
}) {
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "pick" });

  async function read() {
    if (!front || !back) return;
    setPhase({ kind: "reading" });
    try {
      const id = `p-${Date.now().toString(36)}`;
      const r = await scan([front, back], id);
      const p = await photos(front, back).catch(() => ({ front: null, back: null }));
      onAdded(r, p.front, p.back);
    } catch (e) {
      setPhase({
        kind: "error",
        message: e instanceof Error ? e.message : "Something went wrong.",
      });
    }
  }

  const file = (set: (f: File | null) => void) => (e: Event) =>
    set((e.currentTarget as HTMLInputElement).files?.[0] ?? null);

  return (
    <section class="screen">
      <h2 class="screen-title">Add a product</h2>
      <p>
        Two photos: the front, then the back label with the warnings and first aid. Hold it flat.
      </p>
      <label class="photo">
        <span>Front of the bottle {front ? "· added" : ""}</span>
        <input type="file" accept="image/*" capture="environment" onChange={file(setFront)} />
      </label>
      <label class="photo">
        <span>Back label {back ? "· added" : ""}</span>
        <input type="file" accept="image/*" capture="environment" onChange={file(setBack)} />
      </label>
      {phase.kind === "reading" ? (
        <p class="note" role="status">
          Reading the label. This takes about 20 seconds and needs the internet, once per product.
        </p>
      ) : null}
      {phase.kind === "error" ? (
        <p class="note note-error" role="alert">
          {phase.message}
        </p>
      ) : null}
      <div class="stack">
        <button
          type="button"
          class="primary"
          disabled={!front || !back || phase.kind === "reading"}
          onClick={() => void read()}
        >
          Read the label
        </button>
        <button type="button" class="secondary" onClick={onCancel}>
          Back to shelf
        </button>
      </div>
    </section>
  );
}
