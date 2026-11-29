/**
 * The name on a shelf card: at most two lines of whole words, never cut mid-word with "…".
 * Full name if it fits; else without its "and…/with…" tail; else the leading words that fit.
 * About 13 characters fit on a card line at the app's 19 px bold type (phone and desktop).
 */
export const LINE_CHARS = 13;

/** Greedy word wrap: does `text` fit in `lines` lines of `width` characters? */
export function fits(text: string, lines = 2, width = LINE_CHARS): boolean {
  let used = 1;
  let line = 0;
  for (const w of text.split(/\s+/).filter(Boolean)) {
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

export function displayName(name: string): string {
  const full = name.trim();
  if (fits(full)) return full;
  const noTail = full.replace(/\s+(and|with|met|en)\s.*$/i, "");
  if (fits(noTail)) return noTail;
  const words = noTail.split(/\s+/);
  while (words.length > 1 && !fits(words.join(" "))) words.pop();
  return words.join(" ");
}
