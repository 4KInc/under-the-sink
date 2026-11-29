/**
 * The one hazard badge on a shelf card. Display only: it never changes a verdict. Order:
 *   class unknown / low confidence → "Can't confirm" (amber outline)
 *   printed signal word            → DANGER (red) / WARNING (amber) / CAUTION (grey outline)
 *   GHS pictogram, most severe     → Toxic / Corrosive / Health hazard (red);
 *                                    Irritant / Environment (amber)
 *   bleach, acid, ammonia or drain cleaner with neither → "Check label" (amber)
 *   otherwise                      → no badge
 */
import type { LabelRecord } from "./record.js";
import { isUncertain } from "./rules.js";

export type BadgeTone = "danger" | "warning" | "plain" | "uncertain";

export interface HazardBadge {
  tone: BadgeTone;
  /** What the badge says ("DANGER", "Corrosive", "Check label"). */
  label: string;
  /** The signal word exactly as printed when it differs from `label` ("Gevaar"). */
  printed: string | null;
  /** Shape cue so colour is never the only signal. */
  icon: "diamond" | "triangle" | null;
}

/** Most severe first. */
const PICTOGRAMS: readonly [string, string, "danger" | "warning"][] = [
  ["GHS06", "Toxic", "danger"],
  ["GHS05", "Corrosive", "danger"],
  ["GHS08", "Health hazard", "danger"],
  ["GHS07", "Irritant", "warning"],
  ["GHS09", "Environment", "warning"],
];

/** "GHS05", "ghs 05", "GHS5" → "GHS05". */
const ghs = (code: string) => {
  const n = /(\d{1,2})/.exec(code)?.[1];
  return n ? `GHS${n.padStart(2, "0")}` : "";
};

const ICON = { danger: "diamond", warning: "triangle", plain: null, uncertain: null } as const;

export function hazardBadge(r: LabelRecord): HazardBadge | null {
  if (isUncertain(r))
    return { tone: "uncertain", label: "Can't confirm", printed: null, icon: null };

  const s = r.signalWord;
  if (s.value) {
    const tone = s.value === "DANGER" ? "danger" : s.value === "WARNING" ? "warning" : "plain";
    const printed = s.printed && s.printed.toUpperCase() !== s.value ? s.printed : null;
    return { tone, label: s.value, printed, icon: ICON[tone] };
  }

  const codes = new Set(r.pictograms.value.map(ghs));
  const pic = PICTOGRAMS.find(([code]) => codes.has(code));
  if (pic) return { tone: pic[2], label: pic[1], printed: null, icon: ICON[pic[2]] };

  const strong = r.hazardClasses.value.some(
    (c) => c === "hypochlorite" || c === "acid" || c === "ammonia",
  );
  if (strong || r.isDrainCleaner.value)
    return { tone: "warning", label: "Check label", printed: null, icon: "triangle" };

  return null;
}
