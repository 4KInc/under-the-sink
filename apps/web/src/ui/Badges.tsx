import { isUncertain, type LabelRecord } from "@sink/core";

/**
 * One hazard badge per product: the label's signal word on the US scale (DANGER / WARNING /
 * CAUTION), with the printed word when it differs ("Gevaar") on the next line. Red only for DANGER.
 */
/** Shape as well as colour: a diamond for DANGER, a triangle for WARNING, none for CAUTION. */
function BadgeIcon({ tone }: { tone: "danger" | "warning" }) {
  return (
    <svg class="badge-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      {tone === "danger" ? (
        <rect x="4.2" y="4.2" width="11.6" height="11.6" rx="1.6" transform="rotate(45 10 10)" />
      ) : (
        <path d="M10 2.2 18.6 17H1.4z" stroke-linejoin="round" />
      )}
      <path d="M10 7v4.2" class="badge-icon-mark" />
      <circle cx="10" cy={tone === "danger" ? 13.6 : 14.1} r="1.05" class="badge-icon-dot" />
    </svg>
  );
}

export function HazardBadge({ r }: { r: LabelRecord }) {
  if (isUncertain(r)) return <span class="badge badge-caution">Can't confirm</span>;
  const s = r.signalWord;
  if (!s.value) return null;
  const tone = s.value === "DANGER" ? "danger" : s.value === "WARNING" ? "warning" : "plain";
  const printed = s.printed && s.printed.toUpperCase() !== s.value ? s.printed : null;
  return (
    <span class={`badge badge-${tone}`}>
      <span class="badge-word">
        {tone === "plain" ? null : <BadgeIcon tone={tone} />}
        {s.value}
      </span>
      {printed ? <span class="badge-printed">{printed}</span> : null}
    </span>
  );
}
