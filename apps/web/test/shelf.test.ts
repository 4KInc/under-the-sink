import type { LabelRecord } from "@sink/core";
import { describe, expect, it } from "vitest";
import { loadShelf, samplesFrom, saveShelf, STORAGE_KEY } from "../src/shelf/store";
import { suggestions } from "../src/shelf/suggest";
import { NL_SHELF, US_SHELF } from "../../../packages/sink-core/test/fixtures";

describe("shelf store", () => {
  it("round-trips and survives bad data", () => {
    const m = new Map<string, string>();
    const st = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
    };
    expect(loadShelf(st)).toEqual([]);
    const items = [{ record: US_SHELF[0] as LabelRecord, thumb: null, sample: false }];
    saveShelf(items, st);
    expect(loadShelf(st)).toEqual(items);
    m.set(STORAGE_KEY, "{not json");
    expect(loadShelf(st)).toEqual([]);
    m.set(STORAGE_KEY, JSON.stringify({ v: 2, items }));
    expect(loadShelf(st)).toEqual([]);
  });

  it("samples: only entries with an id", () => {
    expect(samplesFrom("x")).toEqual([]);
    expect(samplesFrom([{ raw: {} }, { id: "a", raw: {} }])).toHaveLength(1);
  });
});

describe("suggestions", () => {
  it("leads with a dangerous pair, then first aid, care and storage", () => {
    const s = suggestions(NL_SHELF);
    expect(s).toHaveLength(4);
    expect(s[0]).toMatch(/^Can I use the .* together\?$/);
    expect(s.slice(2)).toEqual([
      "Anything on this shelf I should be careful with?",
      "Which of these shouldn't be stored together?",
    ]);
    expect(suggestions([])).toEqual([]);
    expect(suggestions([US_SHELF.find((r) => r.id === "us-dish") as LabelRecord])).toHaveLength(1);
  });
});
