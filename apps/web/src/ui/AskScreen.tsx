import {
  ANSWER_LANGS,
  fill,
  LOCALES,
  localizeAnswer,
  nameIn,
  type AnswerLang,
  type AskAnswer,
  type UiStrings,
  virtualName,
} from "@sink/core";
import { useEffect, useRef, useState } from "preact/hooks";
import type { DeviceAiState } from "../ai/availability";
import { chooseLanguage, type SecondOpinion } from "../lang/choose";
import type { Ears, Listening, Segment, VoiceInfo } from "../lang/speech";
import type { Translate } from "../lang/translate";
import type { ShelfItem } from "../shelf/store";
import { suggestions } from "../shelf/suggest";
import { AnswerCard } from "./AnswerCard";
import { useHeightVar } from "./hooks";

/** Wait at most `ms` for a second opinion; the answer never waits long for it. */
function within<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
}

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
  const products = a.productIds.map((id) => names.get(id) ?? virtualName(id, a.question));
  return products.length > 0 ? products.join(" + ") : `“${a.question}”`;
}

function DeviceLine({
  state,
  onDownload,
  ui,
}: {
  state: DeviceAiState;
  onDownload: () => void;
  ui: UiStrings;
}) {
  switch (state.kind) {
    case "downloadable":
      return (
        <p class="device">
          {ui.deviceDownloadable}{" "}
          <button type="button" class="link" onClick={onDownload}>
            {ui.deviceGet}
          </button>
        </p>
      );
    case "downloading":
      return (
        <p class="device" role="status">
          {ui.deviceDownloading}
          {state.progress === null ? "…" : ` (${Math.round(state.progress * 100)}%)`}
        </p>
      );
    case "warming":
      // Shown under the question box instead.
      return null;
    case "ready":
      return <p class="device">{ui.deviceReady}</p>;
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
  lang = "en",
  onLang = () => undefined,
  detect = null,
  ears = null,
  voices = [],
  translate = null,
  prepareTranslation = () => undefined,
}: {
  items: readonly ShelfItem[];
  selected?: readonly string[];
  ask: (q: string) => Promise<AskAnswer>;
  device: DeviceAiState;
  onDownload: () => void;
  onClearSelection?: () => void;
  speak: ((parts: readonly Segment[]) => void) | null;
  wide?: boolean;
  /** The answer language (the chip). */
  lang?: AnswerLang;
  onLang?: (l: AnswerLang) => void;
  /** Chrome's on-device Language Detector (second opinion), when there is one. */
  detect?: ((text: string) => Promise<SecondOpinion | null>) | null;
  ears?: Ears | null;
  voices?: readonly VoiceInfo[];
  translate?: Translate | null;
  /** Get on-device translators ready from a click (label language → answer language). */
  prepareTranslation?: (pairs: readonly (readonly [string, string])[]) => void;
}) {
  const ui = LOCALES[lang].ui;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState<Listening | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const toldBrowserSpeech = useRef(false);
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
  const names = new Map(shelf.map((r) => [r.id, nameIn(r, lang)]));
  const namesIn = (l: AnswerLang) => new Map(shelf.map((r) => [r.id, nameIn(r, l)]));
  const photos = new Map(items.map((i) => [i.record.id, i.backs]));
  const fronts = new Map(items.map((i) => [i.record.id, i.front]));
  const picked = items.filter((i) => selected.includes(i.record.id));
  const shown = answers.filter((x) => stillOnShelf(x.answer, names));
  // Suggestions about the selected products first (the pair question pairs a single selection
  // with the shelf product most worth asking about), then the shelf.
  const ideas = suggestions(
    shelf,
    picked.map((i) => i.record),
    lang,
  );

  /**
   * Ask, and answer in the question's language: plain code decides, the on-device detector is a
   * second opinion, a short or unclear question keeps the chip's language. After a spoken question
   * the chip switches only when the transcript is clearly in another language (and says so).
   */
  async function send(q: string, opts: { spoken?: boolean; lang?: AnswerLang } = {}) {
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setText("");
    // The answer is what to look at now: on a phone, close the keyboard.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!opts.spoken) setStatus(null);
    // Still inside the click: label language → likely answer language translators can download.
    const guess = opts.lang ?? chooseLanguage(question, lang).lang;
    prepareTranslation(
      [...new Set(shelf.map((r) => r.language.split("-")[0] ?? "en"))].map(
        (f) => [f, guess] as const,
      ),
    );
    try {
      const second =
        opts.lang || !detect
          ? null
          : await within(
              detect(question).catch(() => null),
              400,
              null,
            );
      const choice = opts.lang
        ? { lang: opts.lang, sure: true }
        : chooseLanguage(question, lang, second);
      let answerLang: AnswerLang = choice.lang;
      if (opts.spoken) {
        answerLang = choice.sure ? choice.lang : lang;
        if (answerLang !== lang)
          setStatus(
            fill(LOCALES[answerLang].ui.switched, { language: LOCALES[answerLang].ui.name }),
          );
      }
      if (answerLang !== lang) onLang(answerLang);
      const raw = await ask(question);
      const byName = new Map(shelf.map((r) => [r.name, nameIn(r, answerLang)]));
      const answer = localizeAnswer(raw, answerLang, byName).answer;
      setAnswers((xs) => [
        {
          answer,
          askedWith: [...selected],
          label: earlierLabel(answer, namesIn(answerLang)),
          key: (nextKey.current += 1),
        },
        ...xs,
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function mic() {
    if (!ears) return;
    if (listening) {
      listening.stop();
      return;
    }
    setStatus(null);
    const l = await ears.listen(lang, setText);
    if (!l.onDevice && !toldBrowserSpeech.current) {
      toldBrowserSpeech.current = true;
      setStatus(ui.browserSpeech);
    }
    setListening(l);
    const heard = await l.result;
    setListening(null);
    if (heard.trim()) await send(heard, { spoken: true });
  }

  return (
    <section class={wide ? "screen ask ask-wide" : "screen ask"}>
      {/* On a wide screen this part scrolls on its own, so the question bar never covers it. */}
      <div
        class="ask-body"
        ref={body}
        {...(wide ? { tabIndex: 0, role: "region", "aria-label": ui.answers } : {})}
      >
        <div class="screen-head">
          <h2 class="screen-title">{ui.askTitle}</h2>
          <DeviceLine state={device} onDownload={onDownload} ui={ui} />
        </div>
        {picked.length > 0 ? (
          <div class="picked">
            <ul aria-label={ui.askingAbout}>
              {picked.map((i) => (
                <li key={i.record.id}>
                  {i.front ? <img src={i.front} alt="" /> : null}
                  <span>{nameIn(i.record, lang)}</span>
                </li>
              ))}
            </ul>
            {onClearSelection ? (
              <button type="button" class="ghost" onClick={onClearSelection}>
                {ui.clear}
              </button>
            ) : null}
          </div>
        ) : null}
        {shown.length === 0 ? <p class="hint">{ui.hint}</p> : null}
        <div class="answers">
          {shown.map(({ answer: a, askedWith, label, key }) => {
            const card = (
              <AnswerCard
                answer={a}
                names={namesIn(a.lang ?? "en")}
                photos={photos}
                fronts={fronts}
                speak={speak}
                voices={voices}
                translate={translate}
                onChoose={(name) =>
                  void send(`${a.question} ${fill(LOCALES[a.lang ?? "en"].ui.itWas, { name })}`, {
                    lang: a.lang ?? "en",
                  })
                }
              />
            );
            // An answer for a different selection is never shown as if it were current: it
            // collapses into a dimmed, labelled row and opens only on request.
            return isCurrent(askedWith, selected) ? (
              <div key={key}>{card}</div>
            ) : (
              <details key={key} class="earlier">
                <summary>{fill(ui.earlier, { label })}</summary>
                {card}
              </details>
            );
          })}
        </div>
      </div>
      <div class="dock dock-ask" ref={dock}>
        <div class="suggest" role="group" aria-label={ui.suggested} lang={LOCALES[lang].tag}>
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
          <div class="lang-pick">
            <button
              type="button"
              class="lang-chip"
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label={fill(ui.languageChip, { language: ui.name })}
              onClick={() => setMenu(!menu)}
            >
              <span aria-hidden="true">{ui.short}</span>
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" />
              </svg>
            </button>
            {menu ? (
              <ul
                class="lang-menu"
                role="menu"
                aria-label={fill(ui.languageChip, { language: ui.name })}
              >
                {ANSWER_LANGS.map((l) => (
                  <li key={l} role="none">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={l === lang}
                      lang={LOCALES[l].tag}
                      ref={(el) => {
                        if (el && l === lang) el.focus();
                      }}
                      onKeyDown={(e) => e.key === "Escape" && setMenu(false)}
                      onClick={() => {
                        onLang(l);
                        setMenu(false);
                        setStatus(null);
                      }}
                    >
                      <span class="lang-code" aria-hidden="true">
                        {LOCALES[l].ui.short}
                      </span>
                      {LOCALES[l].ui.name}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <label class="visually-hidden" for="q">
            {ui.yourQuestion}
          </label>
          <input
            id="q"
            type="text"
            value={text}
            lang={LOCALES[lang].tag}
            placeholder={listening ? ui.listening : ui.placeholder}
            onInput={(e) => setText(e.currentTarget.value)}
            autocomplete="off"
          />
          {ears ? (
            <button
              type="button"
              class={listening ? "mic is-on" : "mic"}
              aria-label={listening ? ui.stopListening : ui.speak}
              aria-pressed={listening !== null}
              disabled={busy}
              onClick={() => void mic()}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
                <path
                  d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                />
              </svg>
            </button>
          ) : null}
          <button type="submit" class="primary send" disabled={busy || !text.trim()}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M4 12h13M12 6l6 6-6 6"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
              />
            </svg>
            <span class="send-label">{busy ? ui.checking : ui.ask}</span>
          </button>
        </form>
        {status ? (
          <p class="ask-status" role="status">
            {status}
          </p>
        ) : null}
        {device.kind === "warming" ? (
          <p class="ask-status" role="status">
            {ui.warming}
          </p>
        ) : null}
      </div>
    </section>
  );
}
