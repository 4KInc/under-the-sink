/**
 * 3–4 natural questions for the Ask screen, built from what is on the shelf: a dangerous pair if
 * there is one (the question people most need to ask), first aid, what to be careful with, storage.
 */
import { checkMix, type LabelRecord } from "@sink/core";

const short = (r: LabelRecord) => r.name.replace(/\s+(and|with)\s.*$/i, "");

export function suggestions(shelf: readonly LabelRecord[]): string[] {
  const out: string[] = [];
  outer: for (let i = 0; i < shelf.length; i++) {
    for (let j = i + 1; j < shelf.length; j++) {
      const a = shelf[i] as LabelRecord;
      const b = shelf[j] as LabelRecord;
      if (checkMix([a, b]).verdict === "dont_use_together") {
        out.push(`Can I use the ${short(a)} and the ${short(b)} together?`);
        break outer;
      }
    }
  }
  const first = shelf[0];
  if (first) out.push(`What do I do if the ${short(first)} gets on someone's skin?`);
  if (shelf.length >= 2) out.push("Anything on this shelf I should be careful with?");
  if (shelf.length >= 2) out.push("Which of these shouldn't be stored together?");
  return out.slice(0, 4);
}
