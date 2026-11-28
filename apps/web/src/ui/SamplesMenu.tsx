import { usePopover } from "./hooks";

export const DEFAULT_SAMPLES = [
  { id: "us", name: "US sample shelf" },
  { id: "nl", name: "Dutch sample shelf" },
];

/** The header's small "Samples" menu: load a sample shelf (your own products stay). */
export function SamplesMenu({
  samples,
  onPick,
}: {
  samples: readonly { id: string; name: string }[] | null;
  onPick: (id: string) => void;
}) {
  const { open, setOpen, ref } = usePopover();
  const list = samples && samples.length > 0 ? samples : DEFAULT_SAMPLES;
  return (
    <div class="menu-wrap" ref={ref}>
      <button
        type="button"
        class="pill"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        Samples
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </button>
      {open ? (
        <div class="menu menu-right" role="menu">
          {list.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onPick(s.id);
              }}
            >
              {s.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
