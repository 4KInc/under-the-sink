import type { ShelfItem } from "../shelf/store";
import { Badges } from "./Badges";

/** Simple drawn shapes by product form (never a photo of a brand). */
function Shape({ name }: { name: string }) {
  const n = name.toLowerCase();
  const common = {
    fill: "none",
    stroke: "currentColor",
    "stroke-width": 2.2,
    "stroke-linejoin": "round" as const,
  };
  let d: string;
  if (/wipe/.test(n)) d = "M8 14h32v24H8z M14 14c0-4 4-6 10-6s10 2 10 6";
  else if (/spray|aerosol|insect|pest/.test(n)) d = "M16 18h16v24H16z M20 18v-6h10l4 4 M30 8h6";
  else if (/caps|pods|tablet|dishwasher/.test(n)) d = "M10 18h28v20H10z M10 18l6-8h16l6 8";
  else if (/gel|toilet/.test(n)) d = "M15 20h18l2 22H13z M20 20l2-12h6l4 6";
  else if (/soap|wash|dish/.test(n)) d = "M14 18h20v24H14z M20 18v-5h8v5 M24 13V8h8";
  else d = "M14 16h20v26H14z M19 16v-6h10v6";
  return (
    <svg class="shape" viewBox="0 0 48 48" aria-hidden="true">
      <path d={d} {...common} />
    </svg>
  );
}

export function ShelfScreen({
  items,
  onAdd,
  onAsk,
  onSamples,
  onRemove,
  samplesError,
}: {
  items: readonly ShelfItem[];
  onAdd: () => void;
  onAsk: () => void;
  onSamples: () => void;
  onRemove: (id: string) => void;
  samplesError: string | null;
}) {
  if (items.length === 0) {
    return (
      <section class="screen empty">
        <h2 class="screen-title">Your cleaning shelf is empty</h2>
        <p>
          Take two photos of each product, the front and the back label. I read each label once,
          then answer your questions from what's printed on it.
        </p>
        <div class="stack">
          <button type="button" class="primary" onClick={onAdd}>
            Add a product
          </button>
          <button type="button" class="secondary" onClick={onSamples}>
            Try a sample shelf
          </button>
        </div>
        {samplesError ? <p class="note">{samplesError}</p> : null}
      </section>
    );
  }
  return (
    <section class="screen">
      <div class="screen-head">
        <h2 class="screen-title">Your cleaning shelf</h2>
        <p class="count">
          {items.length} {items.length === 1 ? "product" : "products"}, saved on this device
        </p>
      </div>
      <ul class="shelf">
        {items.map(({ record: r, thumb }) => (
          <li key={r.id} class="shelf-item">
            {thumb ? (
              <img class="thumb" src={thumb} alt="" />
            ) : (
              <span class="thumb thumb-glyph" aria-hidden="true">
                <Shape name={`${r.name} ${r.productType.value}`} />
              </span>
            )}
            <div class="shelf-text">
              <h3>{r.name}</h3>
              <Badges r={r} />
            </div>
            <button
              type="button"
              class="ghost remove"
              aria-label={`Remove ${r.name}`}
              onClick={() => onRemove(r.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div class="stack">
        <button type="button" class="primary" onClick={onAsk}>
          Ask about these
        </button>
        <button type="button" class="secondary" onClick={onAdd}>
          Add a product
        </button>
      </div>
    </section>
  );
}
