import type { LabelRecord } from "@sink/core";
import { describe, expect, it } from "vitest";
import { loadShelf, sampleShelves, saveShelf, STORAGE_KEY } from "../src/shelf/store";
import { suggestions } from "../src/shelf/suggest";
import { NL_SHELF, US_SHELF } from "../../../packages/sink-core/test/fixtures";

const mem = () => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
};

describe("shelf store", () => {
  it("round-trips and survives bad data", () => {
    const st = mem();
    expect(loadShelf(st)).toEqual([]);
    const items = [
      { record: US_SHELF[0] as LabelRecord, front: null, backs: ["b.jpg"], sample: false },
    ];
    expect(saveShelf(items, st)).toBe(true);
    expect(loadShelf(st)).toEqual(items);
    st.m.set(STORAGE_KEY, "{not json");
    expect(loadShelf(st)).toEqual([]);
    st.m.set(STORAGE_KEY, JSON.stringify({ v: 3, items }));
    expect(loadShelf(st)).toEqual([]);
  });

  it("reads a shelf saved by the earlier version", () => {
    const st = mem();
    st.m.set(
      "sink.shelf.v1",
      JSON.stringify({ v: 1, items: [{ record: US_SHELF[0], thumb: "t", sample: false }] }),
    );
    expect(loadShelf(st)).toEqual([{ record: US_SHELF[0], front: "t", backs: [], sample: false }]);
    st.m.set("sink.shelf.v1", JSON.stringify({ v: 9 }));
    expect(loadShelf(st)).toEqual([]);
  });

  it("storage full: saves without the back photos of your own products, else reports it", () => {
    const items = [
      { record: US_SHELF[0] as LabelRecord, front: "f", backs: ["big"], sample: false },
    ];
    let calls = 0;
    const saved: string[] = [];
    const flaky = {
      setItem: (_k: string, v: string) => {
        calls++;
        if (calls === 1) throw new Error("QuotaExceededError");
        saved.push(v);
      },
    };
    expect(saveShelf(items, flaky)).toBe(true);
    expect(JSON.parse(saved[0] as string).items[0].backs).toEqual([]);
    const full = {
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(saveShelf(items, full)).toBe(false);
  });

  it("sample shelves: photo paths under samples/, bad entries skipped", () => {
    expect(sampleShelves("x", "/")).toEqual([]);
    const s = sampleShelves(
      [
        {
          id: "us",
          name: "US sample shelf",
          items: [
            { id: "a", raw: {}, front: "a-front.jpg", backs: ["a-back-1.jpg", 3] },
            { raw: {} },
          ],
        },
        { id: "empty", name: "E", items: [] },
        { name: "no id" },
      ],
      "/base/",
    );
    expect(s).toHaveLength(1);
    expect(s[0]?.items[0]).toMatchObject({
      front: "/base/samples/a-front.jpg",
      backs: ["/base/samples/a-back-1.jpg"],
      sample: true,
    });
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
