/**
 * Is a newly read product already on the shelf? Plain code, no model: the same name (records hold
 * a generic name, never a brand) and the same hazard classes.
 */
import type { LabelRecord } from "@sink/core";
import type { ShelfItem } from "./store";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export function sameProduct(a: LabelRecord, b: LabelRecord): boolean {
  const ca = new Set(a.hazardClasses.value);
  const cb = new Set(b.hazardClasses.value);
  return norm(a.name) === norm(b.name) && ca.size === cb.size && [...ca].every((c) => cb.has(c));
}

export function duplicateOf(r: LabelRecord, items: readonly ShelfItem[]): ShelfItem | null {
  return items.find((i) => sameProduct(i.record, r)) ?? null;
}
