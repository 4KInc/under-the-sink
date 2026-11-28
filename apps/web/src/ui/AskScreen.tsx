import type { AskAnswer } from "@sink/core";
import { useState } from "preact/hooks";
import type { DeviceAiState } from "../ai/availability";
import type { ShelfItem } from "../shelf/store";
import { suggestions } from "../shelf/suggest";
import { AnswerCard } from "./AnswerCard";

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
  ask,
  device,
  onDownload,
  speak,
}: {
  items: readonly ShelfItem[];
  ask: (q: string) => Promise<AskAnswer>;
  device: DeviceAiState;
  onDownload: () => void;
  speak: ((text: string) => void) | null;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState<AskAnswer[]>([]);
  const shelf = items.map((i) => i.record);
  const names = new Map(shelf.map((r) => [r.id, r.name]));
  const photos = new Map(items.map((i) => [i.record.id, i.backs]));
  const fronts = new Map(items.map((i) => [i.record.id, i.front]));

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setText("");
    try {
      const a = await ask(question);
      setAnswers((xs) => [a, ...xs]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section class="screen ask">
      <div class="shelf-strip" aria-label={`Your shelf: ${shelf.map((r) => r.name).join(", ")}`}>
        {shelf.map((r) => (
          <span key={r.id} class="strip-item">
            {r.name}
          </span>
        ))}
      </div>
      <h2 class="screen-title">Ask about your shelf</h2>
      <DeviceLine state={device} onDownload={onDownload} />
      {answers.length === 0 ? (
        <div class="chips">
          {suggestions(shelf).map((s) => (
            <button key={s} type="button" class="chip" onClick={() => void send(s)}>
              {s}
            </button>
          ))}
        </div>
      ) : null}
      <div class="answers">
        {answers.map((a, i) => (
          <AnswerCard
            key={answers.length - i}
            answer={a}
            names={names}
            photos={photos}
            fronts={fronts}
            speak={speak}
            onChoose={(name) => void send(`${a.question} It was the ${name}.`)}
          />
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
        {device.kind === "warming" ? (
          <p class="ask-status" role="status">
            Getting ready… (first time only)
          </p>
        ) : null}
      </form>
    </section>
  );
}
