/**
 * The answer card. Every word comes from the safety core (sink-core) and the quoted labels; the
 * model only chose which products and what kind of question. Verdict first, in words and a shape.
 */
import {
  shownText,
  WORDS,
  type AskAnswer,
  type AskSection,
  type ExposureAnswer,
  type MixAnswer,
} from "@sink/core";
import { useState } from "preact/hooks";
import { PhotoContext, PhotoViewer, Quotes } from "./Quote";

const TONE: Record<MixAnswer["verdict"], "danger" | "caution" | "calm"> = {
  dont_use_together: "danger",
  label_says_dont: "caution",
  cant_confirm: "caution",
  no_printed_danger: "calm",
  which_products: "calm",
};

function Verdict({ tone, text }: { tone: "danger" | "caution" | "calm"; text: string }) {
  return (
    <h2 class={`verdict verdict-${tone}`}>
      {tone === "calm" ? null : (
        <span class="diamond" aria-hidden="true">
          <span>!</span>
        </span>
      )}
      <span>{text}</span>
    </h2>
  );
}

const TEL: [RegExp, string][] = [
  [/911/, "911"],
  [/112/, "112"],
  [/1-800-222-1222/, "18002221222"],
];

function Emergency({ lines }: { lines: readonly string[] }) {
  return (
    <div class="emergency" role="note">
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <p class="call-row">
        {TEL.filter(([re]) => lines.some((l) => re.test(l))).map(([, n]) => (
          <a key={n} class="call" href={`tel:${n}`}>
            Call {n === "18002221222" ? "Poison Control" : n}
          </a>
        ))}
      </p>
    </div>
  );
}

function ExposureView({ s }: { s: ExposureAnswer }) {
  const named = s.firstAid.length > 0;
  return (
    <section class="part">
      <h2 class="part-title">
        {s.firstAid[0]?.productName ? `${s.headline}: ${s.firstAid[0].productName}` : s.headline}
      </h2>
      {named ? null : <Emergency lines={s.emergency} />}
      {s.notes.map((n) => (
        <p key={n} class="note">
          {n}
        </p>
      ))}
      {named ? <Quotes list={s.firstAid} show={4} /> : null}
      {named ? <Emergency lines={s.emergency} /> : null}
    </section>
  );
}

function Section({
  s,
  names,
  fronts,
  onChoose,
}: {
  s: AskSection;
  names: ReadonlyMap<string, string>;
  fronts: ReadonlyMap<string, string | null>;
  onChoose: (name: string) => void;
}) {
  const name = (id: string) => names.get(id) ?? id.replace(/^virtual:/, "");
  switch (s.kind) {
    case "exposure":
      return <ExposureView s={s} />;
    case "choose":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          <div class="chips">
            {s.choices.map((c) => (
              <button
                key={c.id}
                type="button"
                class={fronts.get(c.id) ? "chip chip-photo" : "chip"}
                onClick={() => onChoose(c.name)}
              >
                {fronts.get(c.id) ? <img src={fronts.get(c.id) ?? ""} alt="" /> : null}
                {c.name}
              </button>
            ))}
          </div>
        </section>
      );
    case "mix":
      return (
        <section class="part">
          <Verdict tone={TONE[s.verdict]} text={s.headline} />
          {s.pairs.length > 1 ? (
            // Several products: each pair at this verdict once, with one plain reason.
            <ul class="pairs">
              {s.pairs
                .filter((p) => p.verdict === s.verdict)
                .map((p) => (
                  <li key={`${p.a}+${p.b}`}>
                    <strong>
                      {name(p.a)} and {name(p.b)}
                    </strong>
                    <span>{p.reasons[0]}</span>
                  </li>
                ))}
            </ul>
          ) : (
            s.reasons.map((r) => (
              <p key={r} class="reason">
                {r}
              </p>
            ))
          )}
          <Quotes list={s.citations} />
        </section>
      );
    case "storage":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          {s.apart.length > 0 ? (
            <ul class="pairs">
              {s.apart.map((p) => (
                <li key={`${p.a}+${p.b}`}>
                  <strong>
                    {name(p.a)} and {name(p.b)}
                  </strong>
                  <span>{p.reasons[0]}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {s.notes.map((n) => (
            <p key={n} class="note">
              {n}
            </p>
          ))}
          <Quotes list={s.citations} />
        </section>
      );
    case "care":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          {s.dangerousPairs.length > 0 ? (
            <>
              <Verdict tone="danger" text={WORDS.careDangerousPairs} />
              <ul class="pairs">
                {s.dangerousPairs.map((p) => (
                  <li key={`${p.a}+${p.b}`}>
                    <strong>
                      {p.names[0]} and {p.names[1]}
                    </strong>
                    <span>{p.reasons[0]}</span>
                  </li>
                ))}
              </ul>
              <Quotes list={s.dangerousPairs.map((p) => p.quote)} />
            </>
          ) : null}
          {s.signalProducts.length > 0 ? (
            <>
              <p class="reason">{WORDS.careSignalWords}</p>
              <ul class="pairs">
                {s.signalProducts.map((p) => (
                  <li key={p.id}>
                    <strong>{p.name}</strong>
                    <span>Printed: {p.printed}</span>
                  </li>
                ))}
              </ul>
              <Quotes list={s.signalProducts.flatMap((p) => (p.quote ? [p.quote] : []))} show={1} />
            </>
          ) : null}
          {s.notes.map((n) => (
            <p key={n} class="note">
              {n}
            </p>
          ))}
        </section>
      );
    case "info":
      return (
        <section class="part">
          <h2 class="part-title">{s.headline}</h2>
          {s.products.length > 0 ? (
            <ul class="pairs">
              {s.products.map((p) => (
                <li key={p.id}>
                  <strong>{p.name}</strong>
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
          <Quotes list={s.citations} show={1} />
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
  onChoose,
  speak,
}: {
  answer: AskAnswer;
  names: ReadonlyMap<string, string>;
  photos?: ReadonlyMap<string, readonly string[]>;
  fronts?: ReadonlyMap<string, string | null>;
  onChoose: (name: string) => void;
  speak: ((text: string) => void) | null;
}) {
  const [viewing, setViewing] = useState<{ urls: readonly string[]; title: string } | null>(null);
  return (
    <PhotoContext.Provider value={{ photos, open: (urls, title) => setViewing({ urls, title }) }}>
      {viewing ? <PhotoViewer {...viewing} onClose={() => setViewing(null)} /> : null}
      <article class="answer" aria-live="polite">
        <p class="asked">{answer.question}</p>
        {answer.sections.map((s, i) => (
          <Section key={i} s={s} names={names} fronts={fronts} onChoose={onChoose} />
        ))}
        <footer class="answer-foot">
          <span class="source">{answer.source}</span>
          {speak ? (
            <button type="button" class="ghost" onClick={() => speak(spokenText(answer))}>
              Read aloud
            </button>
          ) : null}
        </footer>
      </article>
    </PhotoContext.Provider>
  );
}
