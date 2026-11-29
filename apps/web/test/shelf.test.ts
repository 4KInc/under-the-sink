import type { LabelRecord } from "@sink/core";
import { describe, expect, it } from "vitest";
import { loadShelf, sampleShelves, saveShelf, STORAGE_KEY } from "../src/shelf/store";
import { suggestions } from "../src/shelf/suggest";
import { displayName, fits, isChemicalWord } from "../src/shelf/displayName";
import { duplicateOf, sameProduct } from "../src/shelf/duplicate";
import { earlierLabel, isCurrent, stillOnShelf } from "../src/ui/AskScreen";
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

const byId = (id: string) => [...US_SHELF, ...NL_SHELF].find((r) => r.id === id) as LabelRecord;

describe("suggestions follow the selection", () => {
  it("two selected: the pair question is about those two", () => {
    const s = suggestions(US_SHELF, [byId("us-glass"), byId("us-dish")]);
    expect(s[0]).toBe("Can I use the glass cleaner and the dish soap together?");
    expect(s[1]).toBe("What do I do if the glass cleaner gets on someone's skin?");
  });

  it("one selected: paired with the shelf product in a dangerous pair with it", () => {
    const s = suggestions(US_SHELF, [byId("us-glass")]);
    // glass cleaner (ammonia) + chlorine bleach is a dangerous pair in the safety core.
    expect(s[0]).toBe("Can I use the glass cleaner and the chlorine bleach together?");
    expect(s[1]).toBe("What do I do if the glass cleaner gets on someone's skin?");
  });

  it("one selected with no dangerous partner still gets a pair question", () => {
    const s = suggestions([byId("us-dish"), byId("us-glass")], [byId("us-dish")]);
    expect(s[0]).toBe("Can I use the dish soap and the glass cleaner together?");
  });

  it("nothing selected: the shelf's dangerous pair, first aid for the first product", () => {
    const s = suggestions(NL_SHELF);
    expect(s[0]).toMatch(/^Can I use the .* together\?$/);
    expect(s[1]).toBe(`What do I do if the ${byId("nl-bleach-gel").name} gets on someone's skin?`);
  });
});

describe("card names: two lines of whole words, never an ellipsis", () => {
  it.each([
    ["chlorine bleach", "chlorine bleach"],
    ["bleach toilet cleaner gel", "bleach toilet cleaner gel"],
    ["all-purpose cleaner disinfectant spray", "all-purpose cleaner"],
    ["multi-surface disinfectant spray", "multi-surface disinfectant"],
    ["multipurpose bleach cleaner and laundry whitener", "multipurpose bleach"],
  ])("%j -> %j", (name, shown) => {
    expect(displayName(name)).toBe(shown);
    expect(fits(displayName(name))).toBe(true);
    expect(displayName(name)).not.toContain("…");
  });
});

describe("card names never drop a chemical or hazard word", () => {
  it.each([
    ["toilet bowl cleaner with bleach", "bleach"],
    ["glass cleaner with ammonia", "ammonia"],
    ["descaler with citric acid", "acid"],
    ["wc-reiniger met bleek", "bleek"],
    ["heavy duty toilet bowl cleaner gel with bleach", "bleach"],
    ["kitchen degreaser spray with sodium hydroxide", "hydroxide"],
    ["window and glass cleaner with ammonia and fresh scent", "ammonia"],
    ["nettoyant WC avec javel", "javel"],
  ])("%j keeps %j", (name, word) => {
    const shown = displayName(name);
    expect(shown.split(" ")).toContain(word);
    expect(fits(shown, 3)).toBe(true);
    expect(shown).not.toContain("…");
  });

  it("uses a third line only when two would lose the chemical word", () => {
    expect(displayName("toilet bowl cleaner with bleach")).toBe("toilet bowl cleaner with bleach");
    expect(fits("toilet bowl cleaner with bleach", 2)).toBe(false);
    // Nothing chemical in the dropped part: still two lines.
    expect(fits(displayName("all-purpose cleaner disinfectant spray"), 2)).toBe(true);
  });

  it("recognises the core's words in several languages", () => {
    for (const w of [
      "bleach",
      "Chlorine",
      "hypochlorite",
      "ammonia",
      "acid",
      "vinegar",
      "azijn",
      "peroxide",
      "lye",
      "hydroxide",
      "quats",
      "ammonium",
      "solvent",
      "enzymes",
      "bleek",
      "javel",
      "lejía",
      "zuur",
      "vinaigre",
      "Essig",
      "ammoniak",
      "wc-bleek",
    ])
      expect(isChemicalWord(w), w).toBe(true);
    for (const w of ["toilet", "cleaner", "spray", "glass", "with", "zuurstof", "fresh"])
      expect(isChemicalWord(w), w).toBe(false);
  });
});

describe("duplicate on Add product (plain code)", () => {
  it("same name and hazard classes is a duplicate; a different class is not", () => {
    const bleach = byId("us-bleach");
    const again = { ...bleach, id: "p-new" };
    expect(sameProduct(bleach, again)).toBe(true);
    expect(sameProduct(bleach, { ...again, name: " Chlorine  Bleach " })).toBe(true);
    expect(
      sameProduct(bleach, {
        ...again,
        hazardClasses: { value: ["acid"], confidence: 0.9 },
      }),
    ).toBe(false);
    expect(sameProduct(bleach, { ...again, name: "bleach gel" })).toBe(false);
    const items = US_SHELF.map((record) => ({ record, front: null, backs: [], sample: false }));
    expect(duplicateOf(again, items)?.record.id).toBe("us-bleach");
    expect(duplicateOf({ ...again, name: "oven cleaner" }, items)).toBeNull();
  });

  const look = (colors: string[], container: string, scent: string, sizeMl: number | null) =>
    ({ colors, container, scent, sizeMl }) as NonNullable<LabelRecord["appearance"]>;

  it("a second cloud read that words the name differently is still a duplicate", () => {
    const bleach = byId("us-bleach");
    const first = {
      ...bleach,
      name: "multipurpose bleach cleaner spray",
      appearance: look(["green", "white", "blue"], "spray", "original", 946),
    };
    const second = {
      ...bleach,
      id: "p-2",
      name: "multi-purpose cleaner with bleach",
      appearance: look(["white", "green", "blue"], "spray", "", 946),
    };
    expect(sameProduct(first, second)).toBe(true);
    // an extra class on the second read
    const extra = {
      ...second,
      hazardClasses: { value: ["hypochlorite", "enzyme_or_surfactant"], confidence: 0.9 },
    } as LabelRecord;
    expect(sameProduct(first, extra)).toBe(true);
    // a different size or container is a different bottle
    expect(sameProduct(first, { ...second, appearance: look(["green"], "spray", "", 500) })).toBe(
      false,
    );
    expect(
      sameProduct(first, { ...first, appearance: look(["green"], "trigger_bottle", "", 946) }),
    ).toBe(false);
  });

  it("two bottles with the same name but a different look are not duplicates", () => {
    const quat = byId("us-glass");
    const fresh = {
      ...quat,
      name: "disinfecting wipes",
      appearance: look(["green", "white", "blue"], "wipes", "fresh scent", 278),
    };
    const lemon = {
      ...quat,
      name: "disinfecting wipes",
      appearance: look(["yellow", "white", "orange"], "wipes", "lemon", 278),
    };
    expect(sameProduct(fresh, lemon)).toBe(false);
    expect(sameProduct(fresh, { ...fresh, id: "again" })).toBe(true);
  });
});

describe("an answer is current only for the selection it was asked with", () => {
  it("compares selections as sets", () => {
    expect(isCurrent([], [])).toBe(true);
    expect(isCurrent(["a", "b"], ["b", "a"])).toBe(true);
    expect(isCurrent(["a", "b"], ["a"])).toBe(false);
    expect(isCurrent([], ["a"])).toBe(false);
    expect(isCurrent(["a"], [])).toBe(false);
  });

  it("labels the earlier answer with its products, or the question", () => {
    const names = new Map([
      ["a", "chlorine bleach"],
      ["b", "glass cleaner"],
    ]);
    const base = {
      question: "q?",
      understanding: {} as never,
      understoodBy: "keywords" as const,
      sections: [],
      source: "",
    };
    expect(earlierLabel({ ...base, productIds: ["a", "b"] }, names)).toBe(
      "chlorine bleach + glass cleaner",
    );
    expect(earlierLabel({ ...base, productIds: ["virtual:acid"] }, names)).toBe("acid");
    expect(earlierLabel({ ...base, productIds: [] }, names)).toBe("“q?”");
    // Answers about products no longer on the shelf are dropped.
    expect(stillOnShelf({ ...base, productIds: ["a", "virtual:acid"] }, names)).toBe(true);
    expect(stillOnShelf({ ...base, productIds: ["a", "us-gone"] }, names)).toBe(false);
  });
});
