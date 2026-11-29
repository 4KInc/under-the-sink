/**
 * Is a newly read product already on the shelf? Plain code, no model. Two reads of the same bottle
 * don't give the same record: the model words the generic name differently ("multipurpose bleach
 * cleaner spray" / "multi-purpose cleaner with bleach") and sometimes adds or drops a hazard class.
 * Two different bottles can share a name ("disinfecting wipes", lemon and fresh). So:
 *   - a front that clearly looks different (container, size, main colour, scent) → not the same;
 *   - else the same name with a hazard class in common → the same;
 *   - else the same look (container, size, two colours in common), a name word in common and a
 *     hazard class in common → the same.
 * Checked against two cloud reads of each of the 27 real products: 27/27 found, 0 of 1,404
 * different-product pairs matched. Display only: it offers Replace / Keep both, never a verdict.
 */
import { nfc, type Appearance, type LabelRecord } from "@sink/core";
import type { ShelfItem } from "./store";

const norm = (s: string) =>
  nfc(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Joining words in the name languages; never product words. */
const STOP = new Set(
  "with and the for of a an met en de het van voor con y el la los las del avec et le les des mit und der die das".split(
    " ",
  ),
);

/** Name words: lower case, "multi-purpose" → "multipurpose", joining words dropped. */
function words(s: string): Set<string> {
  return new Set(
    nfc(s)
      .toLowerCase()
      .replace(/-/g, "")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w !== "" && !STOP.has(w)),
  );
}

const overlap = <T>(a: Iterable<T>, b: Set<T>) => [...a].some((x) => b.has(x));

function looksDifferent(a: Appearance, b: Appearance): boolean {
  if (a.container !== b.container) return true;
  if (a.sizeMl && b.sizeMl && a.sizeMl !== b.sizeMl) return true;
  const [ca, cb] = [a.colors, b.colors];
  const [fa, fb] = [ca[0], cb[0]];
  if (fa && fb && !cb.includes(fa) && !ca.includes(fb)) return true;
  const [sa, sb] = [words(a.scent), words(b.scent)];
  return sa.size > 0 && sb.size > 0 && !overlap(sa, sb);
}

function looksSame(a: Appearance, b: Appearance): boolean {
  const shared = a.colors.filter((c) => b.colors.includes(c)).length;
  return (
    a.container === b.container &&
    (a.sizeMl ?? null) === (b.sizeMl ?? null) &&
    shared >= Math.min(2, a.colors.length, b.colors.length) &&
    shared > 0
  );
}

export function sameProduct(a: LabelRecord, b: LabelRecord): boolean {
  const [la, lb] = [a.appearance, b.appearance];
  if (la && lb && looksDifferent(la, lb)) return false;
  const cb = new Set(b.hazardClasses.value);
  const sharedClass = overlap(a.hazardClasses.value, cb);
  const sameClasses =
    new Set(a.hazardClasses.value).size === cb.size &&
    a.hazardClasses.value.every((c) => cb.has(c));
  if (norm(a.name) === norm(b.name) && (sharedClass || sameClasses)) return true;
  return !!la && !!lb && looksSame(la, lb) && overlap(words(a.name), words(b.name)) && sharedClass;
}

export function duplicateOf(r: LabelRecord, items: readonly ShelfItem[]): ShelfItem | null {
  return items.find((i) => sameProduct(i.record, r)) ?? null;
}
