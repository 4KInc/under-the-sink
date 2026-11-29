/**
 * The name on a shelf card: whole words, never cut mid-word with "…", and never without a word
 * that names a chemical or hazard ("bleach", "ammonia", "citric acid", "bleek"). Order:
 *   full name if it fits on two lines;
 *   without its "and…/with…" tail, if that loses no chemical word;
 *   trailing non-chemical words dropped, if that keeps every chemical word and reads whole;
 *   otherwise the full name on a third line (that card only), trimmed of non-chemical words only
 *   if even three lines aren't enough.
 * About 13 characters fit on a card line at the app's 19 px bold type (phone and desktop).
 * Display only: answers, quotes and Read aloud always use the full name.
 */
import { namedKinds, nfc } from "@sink/core";

export const LINE_CHARS = 13;

/** Words the core's vocabulary doesn't name on their own (UI only; the core is unchanged). */
const MORE_CHEMICALS =
  /^(lye|loog|hydroxides?|hydroxyde|hidr[óo]xido|hydroxid|ammonium|ammoniak[\p{L}\p{N}_]*|amonio|solvents?|solvant|oplosmiddel[\p{L}\p{N}_]*|disolvente|l[öo]sungsmittel|enzymes?|enzym[\p{L}\p{N}_]*|enzima[\p{L}\p{N}_]*|quats?|caustic|bijtend[\p{L}\p{N}_]*|soude|sosa|natron[\p{L}\p{N}_]*|citric|citroenzuur|zitronens[äa]ure|[áa]cido|chlor[\p{L}\p{N}_]*|cloro)$/iu;

const words = (t: string) => t.split(/\s+/).filter(Boolean);

/** Does this word name an active ingredient or hazard? Uses the safety core's own vocabulary. */
export function isChemicalWord(w: string): boolean {
  const bare = nfc(w).replace(/[^\p{L}\p{N}-]/gu, "");
  return (
    bare.length > 0 &&
    (namedKinds(bare).size > 0 ||
      bare.split("-").some((part) => namedKinds(part).size > 0 || MORE_CHEMICALS.test(part)) ||
      MORE_CHEMICALS.test(bare))
  );
}

/** Greedy word wrap: does `text` fit in `lines` lines of `width` characters? */
export function fits(text: string, lines = 2, width = LINE_CHARS): boolean {
  let used = 1;
  let line = 0;
  for (const w of words(text)) {
    if (w.length > width) return false;
    if (line === 0) line = w.length;
    else if (line + 1 + w.length <= width) line += 1 + w.length;
    else {
      used++;
      line = w.length;
    }
  }
  return used <= lines;
}

const CONNECTIVE = /^(and|with|met|en|avec|et|mit|und|con|y)$/i;

/** Drop trailing non-chemical words (never a chemical word) until it fits; null if it can't. */
function trim(text: string, lines: number): string | null {
  const w = words(text);
  while (!fits(w.join(" "), lines)) {
    let i = w.length - 1;
    while (i > 0 && isChemicalWord(w[i] as string)) i--;
    if (i <= 0) return null;
    w.splice(i, 1);
  }
  // Never end on a dangling "with" / "and".
  while (w.length > 1 && CONNECTIVE.test(w[w.length - 1] as string)) w.pop();
  return w.join(" ");
}

export function displayName(name: string): string {
  const full = words(name).join(" ");
  if (fits(full)) return full;
  const chemicals = words(full).filter(isChemicalWord);
  const keepsAll = (t: string) => chemicals.every((c) => words(t).includes(c));

  const noTail = full.replace(/\s+(and|with|met|en|avec|et|mit|und|con|y)\s.*$/i, "");
  if (fits(noTail) && keepsAll(noTail)) return noTail;

  // Trimming may only remove words after the last chemical word ("…bleach spray" → "…bleach"),
  // so the name still reads whole.
  const trimmed = trim(noTail, 2);
  if (trimmed && keepsAll(trimmed) && fullPrefix(full, trimmed)) return trimmed;

  // A chemical word would be lost on two lines: allow a third line at this card.
  if (fits(full, 3)) return full;
  return trim(full, 3) ?? full;
}

/** Is `short` the start of `full` (so only trailing words were dropped)? */
function fullPrefix(full: string, short: string): boolean {
  return full === short || full.startsWith(`${short} `);
}
