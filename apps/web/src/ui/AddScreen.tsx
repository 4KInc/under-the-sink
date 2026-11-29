import type { ScannedLabel } from "@sink/core";
import type { ShelfItem } from "../shelf/store";
import { useEffect, useMemo, useState } from "preact/hooks";

type Photos = { front: string | null; back: string | null };
type Phase =
  | { kind: "pick" }
  | { kind: "reading" }
  | { kind: "error"; message: string }
  | { kind: "duplicate"; r: ScannedLabel; p: Photos; existing: ShelfItem };

const READ_SECONDS = 20;

function CameraIcon() {
  return (
    <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
      <path
        d="M8 16h8l3-5h10l3 5h8v22H8z"
        fill="none"
        stroke="currentColor"
        stroke-width="2.6"
        stroke-linejoin="round"
      />
      <circle cx="24" cy="26" r="7" fill="none" stroke="currentColor" stroke-width="2.6" />
    </svg>
  );
}

/**
 * One photo tile. On a phone the file input opens the camera (capture="environment"); on a desktop
 * it opens the file picker. Once taken it shows the photo and a "Retake" button.
 */
function PhotoTile({
  label,
  hint,
  file,
  onFile,
  disabled,
}: {
  label: string;
  hint: string;
  file: File | null;
  onFile: (f: File | null) => void;
  disabled: boolean;
}) {
  const url = useMemo(
    () => (file && typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const input = (
    <input
      class="visually-hidden"
      type="file"
      accept="image/*"
      capture="environment"
      disabled={disabled}
      onChange={(e) => onFile((e.currentTarget as HTMLInputElement).files?.[0] ?? null)}
    />
  );
  if (!file)
    return (
      <label class="cam-tile">
        <CameraIcon />
        <span class="cam-label">{label}</span>
        <span class="cam-hint">{hint}</span>
        {input}
      </label>
    );
  return (
    <div class="cam-tile is-taken">
      {url ? (
        <img src={url} alt={`${label} photo`} />
      ) : (
        <span class="cam-label">{label} added</span>
      )}
      <span class="cam-done">
        <span class="cam-label-small">{label}</span>
        <label class="retake">
          Retake
          {input}
        </label>
      </span>
    </div>
  );
}

function Reading() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setS((x) => x + 0.25), 250);
    return () => clearInterval(t);
  }, []);
  // Fills to 95% over the usual time, never claims to be done before it is.
  const pct = Math.min(95, (s / READ_SECONDS) * 95);
  return (
    <div class="progress">
      <p role="status">
        <strong>Reading the label…</strong> about {READ_SECONDS} s
      </p>
      <div class="bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p class="muted">This needs the internet, once per product.</p>
    </div>
  );
}

export function AddScreen({
  scan,
  onAdded,
  onCancel,
  photos,
  duplicateOf = () => null,
}: {
  scan: (photos: Blob[], id: string) => Promise<ScannedLabel>;
  /** `replace`: the id of the shelf product this one replaces. */
  onAdded: (r: ScannedLabel, front: string | null, back: string | null, replace?: string) => void;
  onCancel: () => void;
  photos: (front: Blob, back: Blob) => Promise<Photos>;
  /** The shelf product this new one looks like, if any (plain code). */
  duplicateOf?: (r: ScannedLabel) => ShelfItem | null;
}) {
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "pick" });
  const reading = phase.kind === "reading";

  async function read() {
    if (!front || !back) return;
    setPhase({ kind: "reading" });
    try {
      const id = `p-${Date.now().toString(36)}`;
      const r = await scan([front, back], id);
      const p = await photos(front, back).catch(() => ({ front: null, back: null }));
      const existing = duplicateOf(r);
      if (existing) setPhase({ kind: "duplicate", r, p, existing });
      else onAdded(r, p.front, p.back);
    } catch (e) {
      setPhase({
        kind: "error",
        message: e instanceof Error ? e.message : "Something went wrong.",
      });
    }
  }

  return (
    <section class="screen add">
      <h2 class="screen-title">Add a product</h2>
      <p class="lede">
        Two photos: the front, then the back label with the warnings and first aid. Hold it flat, in
        good light.
      </p>
      <div class="cam-grid">
        <PhotoTile
          label="Front"
          hint="The whole bottle"
          file={front}
          onFile={setFront}
          disabled={reading}
        />
        <PhotoTile
          label="Back label"
          hint="Warnings and first aid"
          file={back}
          onFile={setBack}
          disabled={reading}
        />
      </div>
      {reading ? <Reading /> : null}
      {phase.kind === "duplicate" ? (
        <div class="dup" role="alertdialog" aria-labelledby="dup-title" aria-describedby="dup-text">
          <h3 id="dup-title">Already on your shelf</h3>
          <p id="dup-text">This looks like the {phase.existing.record.name} you added before.</p>
          <div class="dup-actions">
            <button
              type="button"
              class="primary"
              autoFocus
              onClick={() =>
                onAdded(phase.r, phase.p.front, phase.p.back, phase.existing.record.id)
              }
            >
              Replace
            </button>
            <button
              type="button"
              class="secondary"
              onClick={() => onAdded(phase.r, phase.p.front, phase.p.back)}
            >
              Keep both
            </button>
          </div>
        </div>
      ) : null}
      {phase.kind === "error" ? (
        <div class="alert" role="alert">
          <p>{phase.message}</p>
        </div>
      ) : null}
      <div class="stack">
        {front && back && !reading && phase.kind !== "duplicate" ? (
          <button type="button" class="primary big" onClick={() => void read()}>
            {phase.kind === "error" ? "Try again" : "Read the label"}
          </button>
        ) : null}
        {!front || !back ? (
          <p class="hint">
            {!front && !back
              ? "Take both photos to continue."
              : !front
                ? "Now the front."
                : "Now the back label."}
          </p>
        ) : null}
        <button type="button" class="secondary" onClick={onCancel} disabled={reading}>
          Back to shelf
        </button>
      </div>
    </section>
  );
}
