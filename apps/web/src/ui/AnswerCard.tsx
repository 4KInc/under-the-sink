/**
 * The answer card. Every word comes from the safety core (sink-core) and the quoted labels; the
 * model only chose which products and what kind of question. The verdict comes first, in words, an
 * icon and the products' own photos; then the label lines it rests on.
 */
import {
  detectLanguage,
  preferLanguage,
  shownText,
  WORDS,
  type AskAnswer,
  type AskSection,
  type Citation,
  type ExposureAnswer,
  type LabelRecord,
  type MixAnswer,
} from "@sink/core";
import { createContext } from "preact";
import { useContext, useState } from "preact/hooks";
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
  const src = front(id);
  return (
    <figure class="pp">
      <span class="pp-img">{src ? <img src={src} alt="" /> : <Shape name={name(id)} />}</span>
      <figcaption>{name(id)}</figcaption>
    </figure>
  );
}

/** Two products side by side with a ✕ between them. */
function Pair({ a, b, small = false }: { a: string; b: string; small?: boolean }) {
  return (
    <div class={small ? "pair pair-small" : "pair"}>
      <ProductPhoto id={a} />
      <span class="pair-x" aria-label="with">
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
  return (
    <ul class="pairs">
      {pairs.map((p) => (
        <li key={`${p.a}+${p.b}`}>
          <Pair a={p.a} b={p.b} small />
          <div>
            <strong>
              {name(p.a)} and {name(p.b)}
            </strong>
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
  if (list.length === 0) return null;
  return (
    <section class="why">
      <h3 class="why-title">Why: from the labels</h3>
      <Quotes list={list} keep={keep} />
    </section>
  );
}

const TEL: [RegExp, string, string][] = [
  [/911/, "911", "Call 911"],
  [/112/, "112", "Call 112"],
  [/1-800-222-1222/, "18002221222", "Call Poison Control"],
];

function Emergency({ lines }: { lines: readonly string[] }) {
  return (
    <div class="emergency" role="note">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <div class="call-row">
        {TEL.filter(([re]) => lines.some((l) => re.test(l))).map(([, n, label]) => (
          <a key={n} class="call" href={`tel:${n}`}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M6.6 3.5l3 3.2-1.8 2.6a12 12 0 0 0 6.9 6.9l2.6-1.8 3.2 3-1.5 3.1C11 21 3 13 3.5 5z"
                fill="currentColor"
              />
            </svg>
            {label}
          </a>
        ))}
      </div>
    </div>
  );
}

/**
 * Multilingual labels print the same first aid in several languages; show each quoted line in the
 * question's language when the same product prints it in that language too (same meaning, by the
 * core's own grouping). Display only: the line shown is still printed on that label.
 */
function inLanguage(
  list: readonly Citation[],
  lang: string,
  records: readonly LabelRecord[],
): Citation[] {
  return list.map((c) => {
    if (c.field !== "firstAid" || c.language.startsWith(lang)) return c;
    const r = records.find((x) => x.id === c.productId);
    const local = (r?.firstAid.value ?? [])
      .filter((l) => l.language.startsWith(lang))
      .map((l): Citation => ({
        ...c,
        original: l.original,
        language: l.language,
        english: l.english,
      }));
    const twin = local.find(
      (l) =>
        preferLanguage([c, l], lang as Parameters<typeof preferLanguage>[1], records).length === 1,
    );
    return twin ?? c;
  });
}

function ExposureView({
  s,
  lang,
  records,
}: {
  s: ExposureAnswer;
  lang: string;
  records: readonly LabelRecord[];
}) {
  const lines = inLanguage(s.firstAid, lang, records);
  return (
    <section class="part">
      <Emergency lines={s.emergency} />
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
  records,
  onChoose,
}: {
  s: AskSection;
  lang: string;
  records: readonly LabelRecord[];
  onChoose: (name: string) => void;
}) {
  const { front } = useContext(Products);
  switch (s.kind) {
    case "exposure":
      return <ExposureView s={s} lang={lang} records={records} />;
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
                onClick={() => onChoose(c.name)}
              >
                {front(c.id) ? <img src={front(c.id) ?? ""} alt="" /> : null}
                {c.name}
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
            headline={tone === "danger" ? WORDS.dontUseTogether : s.headline}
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
              <VerdictCard tone="danger" headline={WORDS.dontUseTogether} />
              <PairList
                pairs={s.dangerousPairs.map((p) => ({ a: p.a, b: p.b, reason: p.reasons[0] }))}
              />
            </>
          ) : null}
          {s.signalProducts.length > 0 ? (
            <>
              <p class="reason">{WORDS.careSignalWords}</p>
              <ul class="products">
                {s.signalProducts.map((p) => (
                  <li key={p.id}>
                    <ProductPhoto id={p.id} />
                    <span>Printed: {p.printed}</span>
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

/** What read-aloud says: the core's words, then the English of each quoted line. */
export function spokenText(a: AskAnswer): string {
  const quotes = a.sections.flatMap((s) =>
    "citations" in s ? s.citations.slice(0, 2).map((c) => `The label says: ${c.english}`) : [],
  );
  return [...shownText(a).slice(1), ...quotes].join(". ");
}

export function AnswerCard({
  answer,
  names,
  photos = new Map(),
  fronts = new Map(),
  records = [],
  onChoose,
  speak,
}: {
  answer: AskAnswer;
  names: ReadonlyMap<string, string>;
  photos?: ReadonlyMap<string, readonly string[]>;
  fronts?: ReadonlyMap<string, string | null>;
  records?: readonly LabelRecord[];
  onChoose: (name: string) => void;
  speak: ((text: string) => void) | null;
}) {
  const [viewing, setViewing] = useState<{ urls: readonly string[]; title: string } | null>(null);
  const lang = detectLanguage(answer.question);
  const products = {
    name: (id: string) => names.get(id) ?? id.replace(/^virtual:/, ""),
    front: (id: string) => fronts.get(id) ?? null,
  };
  return (
    <PhotoContext.Provider value={{ photos, open: (urls, title) => setViewing({ urls, title }) }}>
      <Products.Provider value={products}>
        {viewing ? <PhotoViewer {...viewing} onClose={() => setViewing(null)} /> : null}
        <article class="answer" aria-live="polite">
          <p class="asked">{answer.question}</p>
          {answer.sections.map((s, i) => (
            <Section key={i} s={s} lang={lang} records={records} onChoose={onChoose} />
          ))}
          <footer class="answer-foot">
            <span class="source">{answer.source}</span>
            {speak ? (
              <button type="button" class="ghost" onClick={() => speak(spokenText(answer))}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
                  <path
                    d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                  />
                </svg>
                Read aloud
              </button>
            ) : null}
          </footer>
        </article>
      </Products.Provider>
    </PhotoContext.Provider>
  );
}
