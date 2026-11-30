/**
 * Your shelf, saved on this device only (localStorage). Each product is its label record (text read
 * from the photos once, in the cloud) plus its photos: the front for the shelf card and the back
 * label shown next to each quoted line as proof. Nothing here is sent anywhere.
 */
import { fromRawLabel, type LabelRecord } from "@sink/core";

export interface ShelfItem {
  readonly record: LabelRecord;
  /** Front photo: a data URL (products you added) or a URL (sample shelves). */
  readonly front: string | null;
  /** Back-label photos, same forms. */
  readonly backs: readonly string[];
  readonly sample: boolean;
}

export const STORAGE_KEY = "sink.shelf.v2";
const OLD_KEY = "sink.shelf.v1";

interface Stored {
  readonly v: 2;
  readonly items: ShelfItem[];
}

/** True when this device has never saved a shelf (not even an empty one). */
export function isFirstVisit(storage: Pick<Storage, "getItem"> = localStorage): boolean {
  try {
    return storage.getItem(STORAGE_KEY) === null && storage.getItem(OLD_KEY) === null;
  } catch {
    return false;
  }
}

export function loadShelf(storage: Pick<Storage, "getItem"> = localStorage): ShelfItem[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Stored>;
      return s.v === 2 && Array.isArray(s.items) ? s.items : [];
    }
    const old = storage.getItem(OLD_KEY);
    if (!old) return [];
    const o = JSON.parse(old) as {
      v?: number;
      items?: { record: LabelRecord; thumb: string | null; sample: boolean }[];
    };
    return o.v === 1 && Array.isArray(o.items)
      ? o.items.map((i) => ({ record: i.record, front: i.thumb, backs: [], sample: i.sample }))
      : [];
  } catch {
    return [];
  }
}

/**
 * Save; if the browser's storage is full, save without the back-label photos of products you added
 * (their text record is what answers need). Returns false if even that failed.
 */
export function saveShelf(
  items: readonly ShelfItem[],
  storage: Pick<Storage, "setItem"> = localStorage,
): boolean {
  const put = (xs: readonly ShelfItem[]) =>
    storage.setItem(STORAGE_KEY, JSON.stringify({ v: 2, items: xs }));
  try {
    put(items);
    return true;
  } catch {
    try {
      put(items.map((i) => (i.sample ? i : { ...i, backs: [] })));
      return true;
    } catch {
      return false;
    }
  }
}

export interface SampleShelf {
  readonly id: string;
  readonly name: string;
  readonly items: ShelfItem[];
}

/** The bundled sample shelves: raw label JSON as the scan returned it, re-read with today's rules. */
/** A record's names in other languages ({ es: "…" }), strings only. */
export function withNames(r: LabelRecord, names: unknown): LabelRecord {
  if (typeof names !== "object" || names === null) return r;
  const ok = Object.entries(names).filter(
    (e): e is [string, string] =>
      /^[a-z]{2}$/.test(e[0]) && typeof e[1] === "string" && e[1].trim() !== "",
  );
  return ok.length > 0 ? { ...r, names: Object.fromEntries(ok) } : r;
}

export function sampleShelves(json: unknown, base: string): SampleShelf[] {
  if (!Array.isArray(json)) return [];
  const url = (f: unknown) => (typeof f === "string" ? `${base}samples/${f}` : null);
  return json
    .filter(
      (s): s is { id: string; name: string; items: unknown[] } =>
        typeof s === "object" &&
        s !== null &&
        typeof (s as { id?: unknown }).id === "string" &&
        Array.isArray((s as { items?: unknown }).items),
    )
    .map((s) => ({
      id: s.id,
      name: s.name,
      items: s.items
        .filter(
          (
            x,
          ): x is {
            id: string;
            raw: unknown;
            front?: unknown;
            backs?: unknown;
            names?: unknown;
          } =>
            typeof x === "object" && x !== null && typeof (x as { id?: unknown }).id === "string",
        )
        .map((x) => ({
          record: withNames(fromRawLabel(x.raw, x.id), x.names),
          front: url(x.front),
          backs: Array.isArray(x.backs)
            ? x.backs.map(url).filter((u): u is string => u !== null)
            : [],
          sample: true,
        })),
    }))
    .filter((s) => s.items.length > 0);
}
