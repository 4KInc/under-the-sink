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
import type { SafetyStrings } from "./locales.js";
import { isUncertain } from "./rules.js";

export type BadgeTone = "danger" | "warning" | "plain" | "uncertain";

/** The badge's word in the app language (a key of the locale's safety text). */
export type BadgeWord =
  | "badgeDanger"
  | "badgeWarning"
  | "badgeCaution"
  | "badgeToxic"
  | "badgeCorrosive"
  | "badgeHealth"
  | "badgeIrritant"
  | "badgeEnvironment"
  | "badgeCheck"
  | "badgeCantConfirm";

export interface HazardBadge {
  tone: BadgeTone;
  /** What the badge says in English ("DANGER", "Corrosive", "Check label"). */
  label: string;
  /** The same in the app language: `safety[word]`. */
  word: BadgeWord;
  /** The signal word exactly as printed on this label ("Gevaar", "DANGER"), if it was read. */
  printed: string | null;
  /** Shape cue so colour is never the only signal. */
  icon: "diamond" | "triangle" | null;
}

/** Most severe first. */
const PICTOGRAMS: readonly [string, string, "danger" | "warning", BadgeWord][] = [
  ["GHS06", "Toxic", "danger", "badgeToxic"],
  ["GHS05", "Corrosive", "danger", "badgeCorrosive"],
  ["GHS08", "Health hazard", "danger", "badgeHealth"],
  ["GHS07", "Irritant", "warning", "badgeIrritant"],
  ["GHS09", "Environment", "warning", "badgeEnvironment"],
];

/** "GHS05", "ghs 05", "GHS5" → "GHS05". */
const ghs = (code: string) => {
  const n = /(\d{1,2})/.exec(code)?.[1];
  return n ? `GHS${n.padStart(2, "0")}` : "";
};

const ICON = { danger: "diamond", warning: "triangle", plain: null, uncertain: null } as const;

export function hazardBadge(r: LabelRecord): HazardBadge | null {
  if (isUncertain(r))
    return {
      tone: "uncertain",
      label: "Can't confirm",
      word: "badgeCantConfirm",
      printed: null,
      icon: null,
    };

  const s = r.signalWord;
  if (s.value) {
    const tone = s.value === "DANGER" ? "danger" : s.value === "WARNING" ? "warning" : "plain";
    const word =
      s.value === "DANGER"
        ? "badgeDanger"
        : s.value === "WARNING"
          ? "badgeWarning"
          : "badgeCaution";
    const printed = s.printed?.trim() ? s.printed.trim() : null;
    return { tone, label: s.value, word, printed, icon: ICON[tone] };
  }

  const codes = new Set(r.pictograms.value.map(ghs));
  const pic = PICTOGRAMS.find(([code]) => codes.has(code));
  if (pic) return { tone: pic[2], label: pic[1], word: pic[3], printed: null, icon: ICON[pic[2]] };

  const strong = r.hazardClasses.value.some(
    (c) => c === "hypochlorite" || c === "acid" || c === "ammonia",
  );
  if (strong || r.isDrainCleaner.value)
    return {
      tone: "warning",
      label: "Check label",
      word: "badgeCheck",
      printed: null,
      icon: "triangle",
    };

  return null;
}

/**
 * What the badge shows: the signal word as printed on this label ("Gevaar"), else the badge word in
 * the app language. When the printed word isn't the app language's word, that word goes underneath
 * ("Gevaar" / "Danger" on an English screen; "DANGER" / "Peligro" on a Spanish one).
 */
export function badgeLines(
  b: HazardBadge,
  safety: SafetyStrings,
): { main: string; sub: string | null } {
  const own = safety[b.word];
  if (!b.printed) return { main: own, sub: null };
  const fold = (t: string) => t.normalize("NFC").toLowerCase();
  return { main: b.printed, sub: fold(b.printed) === fold(own) ? null : own };
}
