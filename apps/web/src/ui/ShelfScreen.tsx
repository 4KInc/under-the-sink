import { fill, type UiStrings } from "@sink/core";
import { useEffect, useState } from "preact/hooks";
import { displayName } from "../shelf/displayName";
import type { ShelfItem } from "../shelf/store";
import { HazardBadge } from "./Badges";
import { useHeightVar, usePopover } from "./hooks";
import { Mark } from "./Mark";
import { useWords } from "./lang";
import { defaultSamples } from "./SamplesMenu";

/** "3 products, 2 selected" in the screen language. */
export function countLine(ui: UiStrings, total: number, selected: number): string {
  const products = total === 1 ? ui.productsOne : fill(ui.productsMany, { n: total });
  return selected > 0
    ? fill(ui.countSelected, { products, n: selected })
    : fill(ui.countSaved, { products });
}

/** Simple drawn shapes by product form, for products without a front photo. */
export function Shape({ name }: { name: string }) {
  const n = name.toLowerCase();
  let d: string;
  if (/wipe/.test(n)) d = "M8 14h32v24H8z M14 14c0-4 4-6 10-6s10 2 10 6";
  else if (/spray|aerosol|insect|pest/.test(n)) d = "M16 18h16v24H16z M20 18v-6h10l4 4 M30 8h6";
  else if (/caps|pods|tablet|dishwasher/.test(n)) d = "M10 18h28v20H10z M10 18l6-8h16l6 8";
  else if (/gel|toilet/.test(n)) d = "M15 20h18l2 22H13z M20 20l2-12h6l4 6";
  else if (/soap|wash|dish/.test(n)) d = "M14 18h20v24H14z M20 18v-5h8v5 M24 13V8h8";
  else d = "M14 16h20v26H14z M19 16v-6h10v6";
  return (
    <svg class="shape" viewBox="0 0 48 48" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" />
    </svg>
  );
}

function Tile({
  item,
  selected,
  onToggle,
  onRemove,
}: {
  item: ShelfItem;
  selected: boolean;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const { ui } = useWords();
  // Keyboard and screen-reader users land on the first choice when the menu opens.
  useEffect(() => {
    if (open) ref.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open, ref]);
  const r = item.record;
  const shown = displayName(r.name);
  return (
    <div
      class={selected ? "tile is-selected" : "tile"}
      ref={ref}
      // Long-press on a phone (and right-click) opens the same menu as ⋯.
      onContextMenu={(e) => {
        e.preventDefault();
        setOpen(true);
      }}
    >
      <button type="button" class="tile-select" aria-pressed={selected} onClick={onToggle}>
        <span class="tile-photo">
          {item.front ? (
            <img src={item.front} alt="" loading="lazy" />
          ) : (
            <Shape name={`${r.name} ${r.productType.value}`} />
          )}
          {selected ? (
            <span class="check" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22">
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="3"
                />
              </svg>
            </span>
          ) : null}
        </span>
        {shown === r.name ? (
          <span class="tile-name">{r.name}</span>
        ) : (
          <>
            <span class="tile-name" aria-hidden="true" title={r.name}>
              {shown}
            </span>
            <span class="visually-hidden">{r.name}</span>
          </>
        )}
        <span class="tile-badge">
          <HazardBadge r={r} />
        </span>
      </button>
      <button
        type="button"
        class="tile-more"
        aria-label={fill(ui.moreFor, { name: r.name })}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span class="tile-more-dot">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="5" cy="12" r="2.2" fill="currentColor" />
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            <circle cx="19" cy="12" r="2.2" fill="currentColor" />
          </svg>
        </span>
      </button>
      {open ? (
        <>
          {/* Phone: a bottom sheet over a scrim. Desktop: a small menu just below the ⋯ button. */}
          <div class="menu-scrim" aria-hidden="true" onClick={() => setOpen(false)} />
          <div class="menu tile-menu" role="menu" aria-label={r.name}>
            <p class="menu-title" aria-hidden="true">
              {r.name}
            </p>
            <button
              type="button"
              role="menuitem"
              aria-label={fill(ui.removeName, { name: r.name })}
              onClick={() => {
                setOpen(false);
                onRemove();
              }}
            >
              {ui.remove}
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-cancel"
              onClick={() => setOpen(false)}
            >
              {ui.cancel}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Empty({
  samples,
  onAdd,
  onSample,
  samplesError,
}: {
  samples: readonly { id: string; name: string }[] | null;
  onAdd: () => void;
  onSample: (id: string) => void;
  samplesError: string | null;
}) {
  const [picking, setPicking] = useState(false);
  const { ui } = useWords();
  const list = samples && samples.length > 0 ? samples : defaultSamples(ui);
  return (
    <section class="screen empty">
      <Mark size={72} />
      <h2 class="screen-title">{ui.emptyTitle}</h2>
      <p class="lede">{ui.emptyLede}</p>
      <div class="stack">
        <button type="button" class="primary big" onClick={onAdd}>
          {ui.addProduct}
        </button>
        {picking ? (
          <div class="sample-pick" role="group" aria-labelledby="sample-pick-title">
            <p id="sample-pick-title">{ui.whichSample}</p>
            <div class="sample-pick-row">
              {list.map((s) => (
                <button key={s.id} type="button" class="secondary" onClick={() => onSample(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button type="button" class="secondary" onClick={() => setPicking(true)}>
            {ui.trySample}
          </button>
        )}
      </div>
      {samplesError ? <p class="note">{samplesError}</p> : null}
    </section>
  );
}

export function ShelfScreen({
  items,
  selected,
  samples,
  wide,
  onToggle,
  onAdd,
  onAsk,
  onSample,
  onRemove,
  samplesError,
  saveProblem,
}: {
  items: readonly ShelfItem[];
  selected: readonly string[];
  samples: readonly { id: string; name: string }[] | null;
  wide: boolean;
  onToggle: (id: string) => void;
  onAdd: () => void;
  onAsk: () => void;
  onSample: (id: string) => void;
  onRemove: (id: string) => void;
  samplesError: string | null;
  saveProblem: boolean;
}) {
  if (items.length === 0)
    return (
      <Empty samples={samples} onAdd={onAdd} onSample={onSample} samplesError={samplesError} />
    );
  return (
    <Grid
      {...{ items, selected, wide, onToggle, onAdd, onAsk, onRemove, samplesError, saveProblem }}
    />
  );
}

function Grid({
  items,
  selected,
  wide,
  onToggle,
  onAdd,
  onAsk,
  onRemove,
  samplesError,
  saveProblem,
}: {
  items: readonly ShelfItem[];
  selected: readonly string[];
  wide: boolean;
  onToggle: (id: string) => void;
  onAdd: () => void;
  onAsk: () => void;
  onRemove: (id: string) => void;
  samplesError: string | null;
  saveProblem: boolean;
}) {
  const dock = useHeightVar("--dock-h");
  const { ui } = useWords();
  const n = selected.length;
  return (
    <section class="screen shelf-screen">
      <div class="screen-head shelf-head">
        <div>
          <h2 class="screen-title">{ui.shelfTitle}</h2>
          <p class="count">{countLine(ui, items.length, n)}</p>
        </div>
        <button type="button" class="secondary head-add" onClick={onAdd}>
          <span aria-hidden="true">+</span> {ui.addProduct}
        </button>
      </div>
      <p class="hint">{wide ? ui.hintSelect : ui.hintTap}</p>
      <ul class="grid">
        {items.map((i) => (
          <li key={i.record.id}>
            <Tile
              item={i}
              selected={selected.includes(i.record.id)}
              onToggle={() => onToggle(i.record.id)}
              onRemove={() => onRemove(i.record.id)}
            />
          </li>
        ))}
      </ul>
      {saveProblem ? (
        <p class="note note-error" role="alert">
          {ui.storageFull}
        </p>
      ) : null}
      {samplesError ? <p class="note">{samplesError}</p> : null}
      {wide ? null : (
        <div class="dock dock-cta" ref={dock}>
          <button type="button" class="primary big" onClick={onAsk}>
            {n > 0 ? fill(ui.askAboutThese, { n }) : ui.askAboutShelf}
          </button>
        </div>
      )}
    </section>
  );
}
