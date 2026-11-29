/**
 * The answer card. Every word comes from the safety core (sink-core) and the quoted labels; the
 * model only chose which products and what kind of question. The verdict comes first, in words, an
 * icon and the products' own photos; then the label lines it rests on.
 */
import {
  fill,
  LOCALES,
  safetyStrings,
  shownText,
  type AnswerLang,
  type AskAnswer,
  type AskSection,
  type Citation,
  type ExposureAnswer,
  type MixAnswer,
  virtualName,
} from "@sink/core";
import { createContext } from "preact";
import { useContext, useState } from "preact/hooks";
import { pickVoice, type Segment, type VoiceInfo } from "../lang/speech";
import type { Translate } from "../lang/translate";
import { LangContext, useWords } from "./lang";
import { PhotoContext, PhotoViewer, Quotes } from "./Quote";
import { Shape } from "./ShelfScreen";

type Tone = "danger" | "caution" | "calm";

const TONE: Record<MixAnswer["verdict"], Tone> = {
  dont_use_together: "danger",
  label_says_dont: "caution",
  cant_confirm: "caution",
  no_printed_danger: "calm",
  which_products: "calm",
};

/** Product names and front photos by id, for the whole card. */
const Products = createContext<{
  name: (id: string) => string;
  front: (id: string) => string | null;
}>({ name: (id) => id, front: () => null });

function Icon({ tone }: { tone: Tone }) {
  if (tone === "danger")
    return (
      <svg class="v-icon" viewBox="0 0 40 40" aria-hidden="true">
        <rect x="8" y="8" width="24" height="24" rx="3" transform="rotate(45 20 20)" />
        <path d="M20 11.5v11" />
        <circle cx="20" cy="27.5" r="1.6" />
      </svg>
    );
  if (tone === "caution")
    return (
      <svg class="v-icon" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M20 5l16 29H4z" />
        <path d="M20 15v9" />
        <circle cx="20" cy="29" r="1.6" />
      </svg>
    );
  return (
    <svg class="v-icon" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="15" />
      <path d="M20 18v10" />
      <circle cx="20" cy="12.5" r="1.6" />
    </svg>
  );
}

function ProductPhoto({ id }: { id: string }) {
  const { name, front } = useContext(Products);
  const { ui } = useWords();
  const src = front(id);
  // A chemical the question named that isn't on the shelf ("vinegar"): no photo, and said so.
  const off = id.startsWith("virtual:");
  return (
    <figure class={off ? "pp pp-off" : "pp"}>
      <span class="pp-img">{src ? <img src={src} alt="" /> : <Shape name={name(id)} />}</span>
      <figcaption>
        {name(id)}
        {off ? <span class="pp-note">{ui.notOnShelf}</span> : null}
      </figcaption>
    </figure>
  );
}

/** Two products side by side with a ✕ between them. */
function Pair({ a, b, small = false }: { a: string; b: string; small?: boolean }) {
  const { ui } = useWords();
  return (
    <div class={small ? "pair pair-small" : "pair"}>
      <ProductPhoto id={a} />
      <span class="pair-x" aria-label={ui.with}>
        ✕
      </span>
      <ProductPhoto id={b} />
    </div>
  );
}

function VerdictCard({
  tone,
  headline,
  reason,
  pair,
}: {
  tone: Tone;
  headline: string;
  reason?: string | undefined;
  pair?: { a: string; b: string } | undefined;
}) {
  return (
    <div class={`verdict-card v-${tone}`}>
      <h2 class="verdict">
        <Icon tone={tone} />
        <span>{headline}</span>
      </h2>
      {pair ? <Pair a={pair.a} b={pair.b} /> : null}
      {reason ? <p class="reason">{reason}</p> : null}
    </div>
  );
}

function PairList({
  pairs,
}: {
  pairs: readonly { a: string; b: string; reason?: string | undefined }[];
}) {
  const { name } = useContext(Products);
  const { ui } = useWords();
  return (
    <ul class="pairs">
      {pairs.map((p) => (
        <li key={`${p.a}+${p.b}`}>
          <Pair a={p.a} b={p.b} small />
          <div>
            <strong>{fill(ui.pairAnd, { a: name(p.a), b: name(p.b) })}</strong>
            {p.reason ? <span>{p.reason}</span> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Why({
  list,
  keep,
}: {
  list: readonly Citation[];
  keep?: ((c: Citation) => boolean) | undefined;
}) {
  const { safety } = useWords();
  if (list.length === 0) return null;
  return (
    <section class="why">
      <h3 class="why-title">{safety.why}</h3>
      <Quotes list={list} keep={keep} />
    </section>
  );
}

type Tel = readonly [RegExp, string, "call911" | "call112" | "callPoison"];
const CALL_911: Tel = [/911/, "911", "call911"];
const CALL_112: Tel = [/112/, "112", "call112"];
const POISON_US: Tel = [/1-800-222-1222/, "18002221222", "callPoison"];

/** Both numbers always (we don't know where the user is); the label's region only sets the order. */
function callOrder(region: ExposureAnswer["region"]): readonly Tel[] {
  return region === "EU" ? [CALL_112, CALL_911, POISON_US] : [CALL_911, CALL_112, POISON_US];
}

function Emergency({
  lines,
  region,
}: {
  lines: readonly string[];
  region: ExposureAnswer["region"];
}) {
  const { ui } = useWords();
  return (
    <div class="emergency" role="note">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <div class="call-row">
        {callOrder(region)
          .filter(([re]) => lines.some((l) => re.test(l)))
          .map(([, n, label]) => (
            <a key={n} class="call" href={`tel:${n}`}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path
                  d="M6.6 3.5l3 3.2-1.8 2.6a12 12 0 0 0 6.9 6.9l2.6-1.8 3.2 3-1.5 3.1C11 21 3 13 3.5 5z"
                  fill="currentColor"
                />
              </svg>
              {ui[label]}
            </a>
          ))}
      </div>
    </div>
  );
}

function ExposureView({ s, lang }: { s: ExposureAnswer; lang: string }) {
  const lines = s.firstAid;
  return (
    <section class="part">
      <Emergency lines={s.emergency} region={s.region} />
      <h2 class="part-title">{s.headline}</h2>
      {s.notes.map((n) => (
        <p key={n} class="note">
          {n}
        </p>
      ))}
      {lines.length > 0 ? (
        // The question's language and English first; other languages under "Show all".
        <Quotes
          list={lines}
          show={3}
          keep={(c) => c.language.startsWith(lang) || c.language.startsWith("en")}
        />
      ) : null}
    </section>
  );
}

function Section({
  s,
  lang,
  onChoose,
}: {
  s: AskSection;
  lang: string;
  onChoose: (name: string) => void;
}) {
  const { front, name } = useContext(Products);
  const { safety, ui } = useWords();
  switch (s.kind) {
    case "exposure":
      return <ExposureView s={s} lang={lang} />;
    case "choose":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          <div class="choose">
            {s.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                class={front(c.id) ? "chip chip-photo" : "chip"}
                onClick={() => onChoose(name(c.id))}
              >
                {front(c.id) ? <img src={front(c.id) ?? ""} alt="" /> : null}
                {name(c.id)}
              </button>
            ))}
          </div>
        </section>
      );
    case "mix": {
      const tone = TONE[s.verdict];
      const one = s.pairs.length === 1 ? s.pairs[0] : undefined;
      const worst = s.pairs.filter((p) => p.verdict === s.verdict);
      return (
        <section class="part">
          <VerdictCard
            tone={tone}
            headline={tone === "danger" ? safety.dontUseTogether : s.headline}
            pair={one}
            reason={one ? s.reasons[0] : s.pairs.length > 1 ? undefined : s.reasons[0]}
          />
          {s.pairs.length > 1 ? (
            // Several products: each pair at this verdict once, with one plain reason.
            <PairList pairs={worst.map((p) => ({ a: p.a, b: p.b, reason: p.reasons[0] }))} />
          ) : null}
          <Why list={s.citations} />
        </section>
      );
    }
    case "storage":
      return (
        <section class="part">
          <VerdictCard tone={s.apart.length > 0 ? "caution" : "calm"} headline={s.headline} />
          {s.apart.length > 0 ? (
            <PairList pairs={s.apart.map((p) => ({ a: p.a, b: p.b, reason: p.reasons[0] }))} />
          ) : null}
          {s.notes.map((n) => (
            <p key={n} class="note">
              {n}
            </p>
          ))}
          <Why list={s.citations} />
        </section>
      );
    case "care":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          {s.dangerousPairs.length > 0 ? (
            <>
              <VerdictCard tone="danger" headline={safety.dontUseTogether} />
              <PairList
                pairs={s.dangerousPairs.map((p) => ({ a: p.a, b: p.b, reason: p.reasons[0] }))}
              />
            </>
          ) : null}
          {s.signalProducts.length > 0 ? (
            <>
              <p class="reason">{safety.careSignalWords}</p>
              <ul class="products">
                {s.signalProducts.map((p) => (
                  <li key={p.id}>
                    <ProductPhoto id={p.id} />
                    <span>{fill(ui.printed, { word: p.printed })}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {s.notes.map((n) => (
            <p key={n} class="note">
              {n}
            </p>
          ))}
          <Why
            list={[
              ...s.dangerousPairs.map((p) => p.quote),
              ...s.signalProducts.flatMap((p) => (p.quote ? [p.quote] : [])),
            ]}
          />
        </section>
      );
    case "info":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          {s.products.length > 0 ? (
            <ul class="products">
              {s.products.map((p) => (
                <li key={p.id}>
                  <ProductPhoto id={p.id} />
                  {p.summary ? <span>{p.summary}</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
          {s.notes.map((n) => (
            <p key={n} class="note">
              {n}
            </p>
          ))}
          <Why list={s.citations} />
        </section>
      );
  }
}

/**
 * What read-aloud says, as parts with their language: the answer in its language, then each quoted
 * label line in its own language. A label line with no voice on this device is skipped (counted).
 */
export function spokenParts(
  a: AskAnswer,
  voices: readonly VoiceInfo[],
): { parts: Segment[]; skipped: number } {
  const lang: AnswerLang = a.lang ?? "en";
  const parts: Segment[] = [{ text: shownText(a).slice(1).join(". "), lang }];
  let skipped = 0;
  for (const s of a.sections) {
    if (!("citations" in s)) continue;
    for (const c of s.citations.slice(0, 2)) {
      if (c.field === "rule") continue;
      if (!pickVoice(voices, c.language)) {
        skipped++;
        continue;
      }
      parts.push(
        { text: safetyStrings(lang).labelSays, lang },
        { text: c.original, lang: c.language },
      );
    }
  }
  return { parts, skipped };
}

export function AnswerCard({
  answer,
  names,
  photos = new Map(),
  fronts = new Map(),
  onChoose,
  speak,
  voices = [],
  translate = null,
}: {
  answer: AskAnswer;
  names: ReadonlyMap<string, string>;
  photos?: ReadonlyMap<string, readonly string[]>;
  fronts?: ReadonlyMap<string, string | null>;
  onChoose: (name: string) => void;
  speak: ((parts: readonly Segment[]) => void) | null;
  voices?: readonly VoiceInfo[];
  translate?: Translate | null;
}) {
  const [viewing, setViewing] = useState<{ urls: readonly string[]; title: string } | null>(null);
  const lang: AnswerLang = answer.lang ?? "en";
  const ui = LOCALES[lang].ui;
  const voice = pickVoice(voices, LOCALES[lang].tag);
  const spoken = spokenParts(answer, voices);
  const products = {
    name: (id: string) => names.get(id) ?? virtualName(id, answer.question),
    front: (id: string) => fronts.get(id) ?? null,
  };
  return (
    <PhotoContext.Provider value={{ photos, open: (urls, title) => setViewing({ urls, title }) }}>
      <LangContext.Provider value={{ lang, translate, nameOf: (id) => names.get(id) }}>
        <Products.Provider value={products}>
          {viewing ? <PhotoViewer {...viewing} onClose={() => setViewing(null)} /> : null}
          <article class="answer" aria-live="polite" lang={LOCALES[lang].tag}>
            <p class="asked">{answer.question}</p>
            {answer.sections.map((s, i) => (
              <Section key={i} s={s} lang={lang} onChoose={onChoose} />
            ))}
            <footer class="answer-foot">
              <span class="source">{answer.source}</span>
              {speak && voice ? (
                <span class="read">
                  <button type="button" class="ghost" onClick={() => speak(spoken.parts)}>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
                      <path
                        d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                      />
                    </svg>
                    {ui.readAloud}
                  </button>
                  {spoken.skipped > 0 ? <span class="muted small">{ui.labelNotRead}</span> : null}
                </span>
              ) : speak ? (
                <span class="muted small">{fill(ui.noVoice, { language: ui.name })}</span>
              ) : null}
            </footer>
          </article>
        </Products.Provider>
      </LangContext.Provider>
    </PhotoContext.Provider>
  );
}
