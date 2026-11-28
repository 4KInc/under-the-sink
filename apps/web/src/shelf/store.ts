/**
 * Your shelf, saved on this device only (localStorage). Each product is its label record (text read
 * from the photos once, in the cloud) plus, for products you added, a small photo of the front.
 * Nothing here is sent anywhere.
 */
import { fromRawLabel, type LabelRecord } from "@sink/core";

export interface ShelfItem {
  readonly record: LabelRecord;
  /** Small JPEG data URL of the front photo (only for products you added). */
  readonly thumb: string | null;
  readonly sample: boolean;
}

export const STORAGE_KEY = "sink.shelf.v1";

interface Stored {
  readonly v: 1;
  readonly items: ShelfItem[];
}

export function loadShelf(storage: Pick<Storage, "getItem"> = localStorage): ShelfItem[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const s = JSON.parse(raw) as Partial<Stored>;
    return s.v === 1 && Array.isArray(s.items) ? s.items : [];
  } catch {
    return [];
  }
}

export function saveShelf(
  items: readonly ShelfItem[],
  storage: Pick<Storage, "setItem"> = localStorage,
): void {
  storage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, items }));
}

/** The bundled sample shelf: raw label JSON as the scan returned it, re-read with today's rules. */
export function samplesFrom(json: unknown): ShelfItem[] {
  if (!Array.isArray(json)) return [];
  return json
    .filter(
      (x): x is { id: string; raw: unknown } =>
        typeof x === "object" && x !== null && typeof (x as { id?: unknown }).id === "string",
    )
    .map((x) => ({ record: fromRawLabel(x.raw, x.id), thumb: null, sample: true }));
}
