import { WORDS, type Citation } from "@sink/core";

/** A label line as printed (in its own language), with the English under it when it differs. */
export function Quote({ c }: { c: Citation }) {
  const rule = c.field === "rule";
  const translated = !c.language.startsWith("en") && c.english && c.english !== c.original;
  return (
    <figure class={rule ? "quote quote-rule" : "quote"}>
      <figcaption>
        {rule ? WORDS.generalRule : `From the ${c.productName ?? "product"} label`}
      </figcaption>
      <blockquote lang={c.language}>{c.original}</blockquote>
      {translated ? (
        <p class="quote-english" lang="en">
          In English: {c.english}
        </p>
      ) : null}
    </figure>
  );
}

export function Quotes({ list, show = 2 }: { list: readonly Citation[]; show?: number }) {
  const first = list.slice(0, show);
  const rest = list.slice(show);
  return (
    <div class="quotes">
      {first.map((c, i) => (
        <Quote key={i} c={c} />
      ))}
      {rest.length > 0 ? (
        <details>
          <summary>
            Show {rest.length} more label {rest.length === 1 ? "line" : "lines"}
          </summary>
          {rest.map((c, i) => (
            <Quote key={i} c={c} />
          ))}
        </details>
      ) : null}
    </div>
  );
}
