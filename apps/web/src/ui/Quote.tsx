import { WORDS, type Citation } from "@sink/core";
import { createContext } from "preact";
import { useContext, useEffect, useRef } from "preact/hooks";

/** Back-label photos by product id, and how to open one big. */
export const PhotoContext = createContext<{
  photos: ReadonlyMap<string, readonly string[]>;
  open: (urls: readonly string[], title: string) => void;
}>({ photos: new Map(), open: () => undefined });

/**
 * The phrase in a label line that carries the meaning ("do not mix", "chlorine gas", "rinse with
 * water"), bolded so the eye finds it. Display only: the line itself is shown exactly as printed.
 */
const KEY =
  /(?<![\p{L}])(do not mix|never mix|not (?:be )?mixed|niet (?:samen )?(?:vermengen|mengen|gebruiken)|never use with|do not use (?:together|with)|nooit mengen|nicht (?:mit [\p{L} ]+ )?mischen|ne pas mélanger|chlorine gas|chloorgas|toxic gas(?:es)?|giftige gass?en|gevaarlijke gass?en|hazardous gases|dangerous gases|gaz dangereux|rinse (?:cautiously |immediately )?(?:with|thoroughly)[\p{L} ]*?water|(?:voorzichtig )?(?:af)?spoel(?:en)? (?:voorzichtig |onmiddellijk )?(?:met|grondig)[\p{L} ]*?water|call a poison (?:control )?cent(?:er|re)|antigifcentrum|do not induce vomiting|geen braken opwekken|keep out of (?:the )?reach of children|buiten (?:het )?bereik van kinderen)/iu;

export function Emphasis({ text }: { text: string }) {
  const m = KEY.exec(text);
  if (!m || m.index === undefined) return <>{text}</>;
  const i = m.index;
  const j = i + m[0].length;
  return (
    <>
      {text.slice(0, i)}
      <strong>{text.slice(i, j)}</strong>
      {text.slice(j)}
    </>
  );
}

/** A label line as printed (in its own language), the English under it, and the label photo as proof. */
export function Quote({ c }: { c: Citation }) {
  const { photos, open } = useContext(PhotoContext);
  const rule = c.field === "rule";
  const translated = !c.language.startsWith("en") && c.english && c.english !== c.original;
  const backs = c.productId ? (photos.get(c.productId) ?? []) : [];
  const name = c.productName ?? "product";
  return (
    <figure class={rule ? "quote quote-rule" : "quote"}>
      {backs.length > 0 ? (
        <button
          type="button"
          class="proof"
          onClick={() => open(backs, `The ${name} label`)}
          aria-label={`See the photo of the ${name} label`}
        >
          <img src={backs[0]} alt="" loading="lazy" />
          <span class="proof-cap" aria-hidden="true">
            Label
          </span>
        </button>
      ) : null}
      <div class="quote-text">
        <figcaption>{rule ? WORDS.generalRule : `From the ${name} label`}</figcaption>
        <blockquote lang={c.language}>
          <Emphasis text={c.original} />
        </blockquote>
        {translated ? (
          <p class="quote-english" lang="en">
            <span class="muted">In English: </span>
            <Emphasis text={c.english} />
          </p>
        ) : null}
      </div>
    </figure>
  );
}

/**
 * At most `show` quote cards (the first ones are the most relevant), then "Show all N label lines".
 * `keep` hides lines from the first view (e.g. other languages); they stay under "Show all".
 */
export function Quotes({
  list,
  show = 2,
  keep,
}: {
  list: readonly Citation[];
  show?: number;
  keep?: ((c: Citation) => boolean) | undefined;
}) {
  if (list.length === 0) return null;
  const kept = keep ? list.filter(keep) : list;
  const first = (kept.length > 0 ? kept : list).slice(0, show);
  const rest = list.filter((c) => !first.includes(c));
  return (
    <div class="quotes">
      {first.map((c, i) => (
        <Quote key={i} c={c} />
      ))}
      {rest.length > 0 ? (
        <details class="more">
          <summary>
            Show all {list.length} label {list.length === 1 ? "line" : "lines"}
          </summary>
          <div class="quotes">
            {rest.map((c, i) => (
              <Quote key={i} c={c} />
            ))}
          </div>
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
