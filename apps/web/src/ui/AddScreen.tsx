import { fill, type ScannedLabel, type UiStrings } from "@sink/core";
import type { ShelfItem } from "../shelf/store";
import { useEffect, useMemo, useState } from "preact/hooks";
import { useWords } from "./lang";

type Photos = { front: string | null; back: string | null };
type Phase =
  | { kind: "pick" }
  | { kind: "reading" }
  | { kind: "error"; problem: string | null }
  | { kind: "duplicate"; r: ScannedLabel; p: Photos; existing: ShelfItem };

const READ_SECONDS = 20;

/** A scan error in the screen language (ScanError carries `problem`); anything else is generic. */
function problemText(ui: UiStrings, problem: string | null): string {
  if (problem === "offline") return ui.scanOffline;
  if (problem === "paused") return ui.scanPaused;
  if (problem === "failed") return ui.scanFailed;
  return ui.somethingWrong;
}

/** navigator.onLine, kept current by the online/offline events. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, []);
  return online;
}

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
  const { ui } = useWords();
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
        <img src={url} alt={fill(ui.photoAlt, { label })} />
      ) : (
        <span class="cam-label">{fill(ui.photoAdded, { label })}</span>
      )}
      <span class="cam-done">
        <span class="cam-label-small">{label}</span>
        <label class="retake">
          {ui.retake}
          {input}
        </label>
      </span>
    </div>
  );
}

function Reading() {
  const { ui } = useWords();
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
        <strong>{ui.readingLabel}</strong> {fill(ui.aboutSeconds, { n: READ_SECONDS })}
      </p>
      <div class="bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      <p class="muted">{ui.needsInternetOnce}</p>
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
  const { ui } = useWords();
  const online = useOnline();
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
      const p = (e as { problem?: unknown } | null)?.problem;
      const problem = typeof p === "string" ? p : null;
      setPhase({ kind: "error", problem });
    }
  }

  return (
    <section class="screen add">
      <h2 class="screen-title">{ui.addProduct}</h2>
      {online ? null : (
        <p class="note note-offline" role="status">
          {ui.offlineAdd}
        </p>
      )}
      <p class="lede">{ui.addLede}</p>
      <div class="cam-grid">
        <PhotoTile
          label={ui.photoFront}
          hint={ui.photoFrontHint}
          file={front}
          onFile={setFront}
          disabled={reading}
        />
        <PhotoTile
          label={ui.photoBack}
          hint={ui.photoBackHint}
          file={back}
          onFile={setBack}
          disabled={reading}
        />
      </div>
      {reading ? <Reading /> : null}
      {phase.kind === "duplicate" ? (
        <div class="dup" role="alertdialog" aria-labelledby="dup-title" aria-describedby="dup-text">
          <h3 id="dup-title">{ui.alreadyOnShelf}</h3>
          <p id="dup-text">{fill(ui.looksLike, { name: phase.existing.record.name })}</p>
          <div class="dup-actions">
            <button
              type="button"
              class="primary"
              autoFocus
              onClick={() =>
                onAdded(phase.r, phase.p.front, phase.p.back, phase.existing.record.id)
              }
            >
              {ui.replace}
            </button>
            <button
              type="button"
              class="secondary"
              onClick={() => onAdded(phase.r, phase.p.front, phase.p.back)}
            >
              {ui.keepBoth}
            </button>
          </div>
        </div>
      ) : null}
      {phase.kind === "error" ? (
        <div class="alert" role="alert">
          <p>{problemText(ui, phase.problem)}</p>
        </div>
      ) : null}
      <div class="stack">
        {front && back && !reading && phase.kind !== "duplicate" ? (
          <button type="button" class="primary big" onClick={() => void read()}>
            {phase.kind === "error" ? ui.tryAgain : ui.readLabel}
          </button>
        ) : null}
        {!front || !back ? (
          <p class="hint">{!front && !back ? ui.takeBoth : !front ? ui.nowFront : ui.nowBack}</p>
        ) : null}
        <button type="button" class="secondary" onClick={onCancel} disabled={reading}>
          {ui.backToShelf}
        </button>
      </div>
    </section>
  );
}
