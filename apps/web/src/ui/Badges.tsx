import { isUncertain, type LabelRecord } from "@sink/core";

/**
 * One hazard badge per product: the label's signal word on the US scale (DANGER / WARNING /
 * CAUTION), with the printed word when it differs ("DANGER · Gevaar"). Red only for DANGER.
 */
export function HazardBadge({ r }: { r: LabelRecord }) {
  if (isUncertain(r)) return <span class="badge badge-caution">Can't confirm</span>;
  const s = r.signalWord;
  if (!s.value) return null;
  const tone = s.value === "DANGER" ? "danger" : s.value === "WARNING" ? "warning" : "plain";
  const printed = s.printed && s.printed.toUpperCase() !== s.value ? s.printed : null;
  return (
    <span class={`badge badge-${tone}`}>
      {s.value}
      {printed ? <span class="badge-printed">{printed}</span> : null}
    </span>
  );
}
