import { WORDS, type Citation } from "@sink/core";
import { createContext } from "preact";
import { useContext, useEffect, useRef } from "preact/hooks";

/** Back-label photos by product id, and how to open one big. */
export const PhotoContext = createContext<{
  photos: ReadonlyMap<string, readonly string[]>;
  open: (urls: readonly string[], title: string) => void;
}>({ photos: new Map(), open: () => undefined });

/** A label line as printed (in its own language), the English under it, and the label photo as proof. */
export function Quote({ c }: { c: Citation }) {
  const { photos, open } = useContext(PhotoContext);
  const rule = c.field === "rule";
  const translated = !c.language.startsWith("en") && c.english && c.english !== c.original;
  const backs = c.productId ? (photos.get(c.productId) ?? []) : [];
  const name = c.productName ?? "product";
  return (
    <figure class={rule ? "quote quote-rule" : backs.length > 0 ? "quote quote-photo" : "quote"}>
      <div class="quote-text">
        <figcaption>{rule ? WORDS.generalRule : `From the ${name} label`}</figcaption>
        <blockquote lang={c.language}>{c.original}</blockquote>
        {translated ? (
          <p class="quote-english" lang="en">
            In English: {c.english}
          </p>
        ) : null}
      </div>
      {backs.length > 0 ? (
        <button
          type="button"
          class="proof"
          onClick={() => open(backs, `The ${name} label`)}
          aria-label={`See the photo of the ${name} label`}
        >
          <img src={backs[0]} alt="" loading="lazy" />
        </button>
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

/** The label photo, full screen. Escape or the button closes it; focus returns where it was. */
export function PhotoViewer({
  urls,
  title,
  onClose,
}: {
  urls: readonly string[];
  title: string;
  onClose: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      before?.focus();
    };
  }, [onClose]);
  return (
    <div class="viewer" role="dialog" aria-modal="true" aria-label={title}>
      <div class="viewer-bar">
        <h2>{title}</h2>
        <button ref={close} type="button" class="primary" onClick={onClose}>
          Close
        </button>
      </div>
      <div class="viewer-photos">
        {urls.map((u, i) => (
          <img key={u} src={u} alt={`${title}, photo ${i + 1} of ${urls.length}`} />
        ))}
      </div>
    </div>
  );
}
