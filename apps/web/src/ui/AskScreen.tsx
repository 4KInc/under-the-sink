import type { AskAnswer } from "@sink/core";
import { useEffect, useRef, useState } from "preact/hooks";
import type { DeviceAiState } from "../ai/availability";
import type { ShelfItem } from "../shelf/store";
import { suggestions } from "../shelf/suggest";
import { AnswerCard } from "./AnswerCard";
import { useHeightVar } from "./hooks";

interface Asked {
  answer: AskAnswer;
  askedWith: readonly string[];
  /** Product names when it was asked, for the "Earlier answer" label. */
  label: string;
  key: number;
}

/** An answer is current only while the selection is exactly the one it was asked with. */
export function isCurrent(askedWith: readonly string[], selected: readonly string[]): boolean {
  return askedWith.length === selected.length && askedWith.every((id) => selected.includes(id));
}

/** An answer about products no longer on the shelf (removed, or another shelf loaded) is dropped. */
export function stillOnShelf(a: AskAnswer, names: ReadonlyMap<string, string>): boolean {
  return a.productIds.every((id) => id.startsWith("virtual:") || names.has(id));
}

/** "chlorine bleach + toilet bowl cleaner", or the question when no product was involved. */
export function earlierLabel(a: AskAnswer, names: ReadonlyMap<string, string>): string {
  const products = a.productIds.map((id) => names.get(id) ?? id.replace(/^virtual:/, ""));
  return products.length > 0 ? products.join(" + ") : `“${a.question}”`;
}

function DeviceLine({ state, onDownload }: { state: DeviceAiState; onDownload: () => void }) {
  switch (state.kind) {
    case "downloadable":
      return (
        <p class="device">
          Answers work on this device, offline, once Chrome has its built-in model.{" "}
          <button type="button" class="link" onClick={onDownload}>
            Get on-device answers
          </button>
        </p>
      );
    case "downloading":
      return (
        <p class="device" role="status">
          Getting the on-device model
          {state.progress === null ? "…" : ` (${Math.round(state.progress * 100)}%)`}
        </p>
      );
    case "warming":
      // Shown under the question box instead.
      return null;
    case "ready":
      return <p class="device">Answers stay on this device.</p>;
    default:
      return null;
  }
}

export function AskScreen({
  items,
  selected = [],
  ask,
  device,
  onDownload,
  onClearSelection,
  speak,
  wide = false,
}: {
  items: readonly ShelfItem[];
  selected?: readonly string[];
  ask: (q: string) => Promise<AskAnswer>;
  device: DeviceAiState;
  onDownload: () => void;
  onClearSelection?: () => void;
  speak: ((text: string) => void) | null;
  wide?: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // Each answer remembers the selection it was asked with (see `isCurrent`).
  const [answers, setAnswers] = useState<Asked[]>([]);
  const dock = useHeightVar("--dock-h");
  const body = useRef<HTMLDivElement>(null);
  const nextKey = useRef(0);
  // The newest answer goes on top: on a wide screen, scroll the answers back to it.
  useEffect(() => {
    if (wide) body.current?.scrollTo?.({ top: 0 });
  }, [answers.length, wide]);
  const shelf = items.map((i) => i.record);
  const names = new Map(shelf.map((r) => [r.id, r.name]));
  const photos = new Map(items.map((i) => [i.record.id, i.backs]));
  const fronts = new Map(items.map((i) => [i.record.id, i.front]));
  const picked = items.filter((i) => selected.includes(i.record.id));
  const shown = answers.filter((x) => stillOnShelf(x.answer, names));
  // Suggestions about the selected products first (the pair question pairs a single selection
  // with the shelf product most worth asking about), then the shelf.
  const ideas = suggestions(
    shelf,
    picked.map((i) => i.record),
  );

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setText("");
    try {
      const answer = await ask(question);
      setAnswers((xs) => [
        {
          answer,
          askedWith: [...selected],
          label: earlierLabel(answer, names),
          key: (nextKey.current += 1),
        },
        ...xs,
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section class={wide ? "screen ask ask-wide" : "screen ask"}>
      {/* On a wide screen this part scrolls on its own, so the question bar never covers it. */}
      <div
        class="ask-body"
        ref={body}
        {...(wide ? { tabIndex: 0, role: "region", "aria-label": "Answers" } : {})}
      >
        <div class="screen-head">
          <h2 class="screen-title">Ask about your shelf</h2>
          <DeviceLine state={device} onDownload={onDownload} />
        </div>
        {picked.length > 0 ? (
          <div class="picked">
            <ul aria-label="Asking about">
              {picked.map((i) => (
                <li key={i.record.id}>
                  {i.front ? <img src={i.front} alt="" /> : null}
                  <span>{i.record.name}</span>
                </li>
              ))}
            </ul>
            {onClearSelection ? (
              <button type="button" class="ghost" onClick={onClearSelection}>
                Clear
              </button>
            ) : null}
          </div>
        ) : null}
        {shown.length === 0 ? (
          <p class="hint">Pick a question below, or type your own, in any language.</p>
        ) : null}
        <div class="answers">
          {shown.map(({ answer: a, askedWith, label, key }) => {
            const card = (
              <AnswerCard
                answer={a}
                names={names}
                photos={photos}
                fronts={fronts}
                speak={speak}
                onChoose={(name) => void send(`${a.question} It was the ${name}.`)}
              />
            );
            // An answer for a different selection is never shown as if it were current: it
            // collapses into a dimmed, labelled row and opens only on request.
            return isCurrent(askedWith, selected) ? (
              <div key={key}>{card}</div>
            ) : (
              <details key={key} class="earlier">
                <summary>Earlier answer: {label}</summary>
                {card}
              </details>
            );
          })}
        </div>
      </div>
      <div class="dock dock-ask" ref={dock}>
        <div class="suggest" role="group" aria-label="Suggested questions">
          {ideas.map((s) => (
            <button key={s} type="button" class="chip" onClick={() => void send(s)}>
              {s}
            </button>
          ))}
        </div>
        <form
          class="ask-bar"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <label class="visually-hidden" for="q">
            Your question
          </label>
          <input
            id="q"
            type="text"
            value={text}
            placeholder="Ask about your products"
            onInput={(e) => setText(e.currentTarget.value)}
            autocomplete="off"
          />
          <button type="submit" class="primary" disabled={busy || !text.trim()}>
            {busy ? "Checking…" : "Ask"}
          </button>
        </form>
        {device.kind === "warming" ? (
          <p class="ask-status" role="status">
            Getting ready… (first time only)
          </p>
        ) : null}
      </div>
    </section>
  );
}
