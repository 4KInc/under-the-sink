import { badgeLines, hazardBadge, type LabelRecord } from "@sink/core";
import { useWords } from "./lang";

/** Shape as well as colour: a diamond for red badges, a triangle for amber, none otherwise. */
function BadgeIcon({ shape }: { shape: "diamond" | "triangle" }) {
  return (
    <svg class="badge-icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      {shape === "diamond" ? (
        <rect x="4.2" y="4.2" width="11.6" height="11.6" rx="1.6" transform="rotate(45 10 10)" />
      ) : (
        <path d="M10 2.2 18.6 17H1.4z" stroke-linejoin="round" />
      )}
      <path d="M10 7v4.2" class="badge-icon-mark" />
      <circle cx="10" cy={shape === "diamond" ? 13.6 : 14.1} r="1.05" class="badge-icon-dot" />
    </svg>
  );
}

const CLASS = {
  danger: "badge-danger",
  warning: "badge-warning",
  plain: "badge-plain",
  uncertain: "badge-caution",
} as const;

/**
 * One hazard badge per product (the rules are in the safety core): the signal word as printed on
 * that label ("Gevaar"), else the most severe pictogram, else "Check label" for bleach, acids,
 * ammonia and drain cleaners. The screen language's word goes underneath when it differs.
 */
export function HazardBadge({ r }: { r: LabelRecord }) {
  const { lang, safety } = useWords();
  const b = hazardBadge(r);
  if (!b) return null;
  const { main, sub } = badgeLines(b, safety);
  return (
    <span class={`badge ${CLASS[b.tone]}`}>
      <span class="badge-word">
        {b.icon ? <BadgeIcon shape={b.icon} /> : null}
        <span lang={b.printed ? r.language || undefined : lang}>{main}</span>
      </span>
      {sub ? (
        <span class="badge-printed" lang={lang}>
          {sub}
        </span>
      ) : null}
    </span>
  );
}
