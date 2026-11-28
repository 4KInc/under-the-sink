import { describe, expect, it } from "vitest";
import {
  composeAnswer,
  fromRawLabel,
  resolveProducts,
  sizeToMl,
  type LabelRecord,
} from "../src/index.js";
import { bleach, dishUS, glass } from "./fixtures.js";

const blueDish: LabelRecord = {
  ...dishUS,
  id: "dish-blue",
  appearance: { colors: ["blue"], container: "squeeze_bottle", scent: "", sizeMl: 560 },
};
const orangeDish: LabelRecord = {
  ...dishUS,
  id: "dish-orange",
  appearance: { colors: ["orange"], container: "jug", scent: "orange", sizeMl: 2660 },
};
const sprayGlass: LabelRecord = {
  ...glass,
  appearance: { colors: ["blue"], container: "spray", scent: "", sizeMl: 946 },
};
const shelf = [bleach, sprayGlass, blueDish, orangeDish];
const ids = (rs: readonly LabelRecord[]) => rs.map((r) => r.id).sort();

describe("naming a product by how it looks", () => {
  it("a colour settles a tie", () => {
    const r = resolveProducts("How much of the orange dish soap do I use?", shelf);
    expect(ids(r.shelf)).toEqual(["dish-orange"]);
    expect(r.ambiguous).toEqual([]);
  });

  it("Dutch colour words and size words work too", () => {
    expect(ids(resolveProducts("Hoeveel dish soap, de oranje?", shelf).shelf)).toEqual([
      "dish-orange",
    ]);
    // Two blue products and nothing else to go on: still a tie.
    expect(resolveProducts("Waar is de blauwe voor?", shelf).ambiguous.map(ids)).toEqual([
      ["dish-blue", "us-glass"],
    ]);
    expect(ids(resolveProducts("How do I use the big dish soap?", shelf).shelf)).toEqual([
      "dish-orange",
    ]);
    expect(ids(resolveProducts("How do I use the small dish soap?", shelf).shelf)).toEqual([
      "dish-blue",
    ]);
  });

  it("pointed at only by its look: 'the spray', 'the orange one'", () => {
    expect(ids(resolveProducts("What is the spray for?", shelf).shelf)).toEqual(["us-glass"]);
    expect(ids(resolveProducts("What's the orange one for?", shelf).shelf)).toEqual([
      "dish-orange",
    ]);
    // A colour that isn't pointing at a product ("my skin is red") picks nothing.
    expect(resolveProducts("my skin is blue now", shelf).shelf).toEqual([]);
  });

  it("still a tie → 'Which one?' for a plain question", () => {
    const a = composeAnswer("How much dish soap should I use?", shelf, null);
    expect(a.sections).toEqual([
      expect.objectContaining({ kind: "choose", headline: "Which one?" }),
    ]);
    expect(
      ids(
        a.sections[0]?.kind === "choose"
          ? a.sections[0].choices.map((c) => ({ id: c.id }) as LabelRecord)
          : [],
      ),
    ).toEqual(["dish-blue", "dish-orange"]);
  });

  it("the chip's re-ask ('It was the …') settles it", () => {
    const named = { ...orangeDish, name: "dish liquid and hand soap" };
    const s2 = [bleach, blueDish, named];
    const r = resolveProducts(
      "How much dish soap should I use? It was the dish liquid and hand soap.",
      s2,
    );
    expect(ids(r.shelf)).toEqual(["dish-orange"]);
  });

  it("a safety question keeps both: over-including only adds caution", () => {
    const a = composeAnswer("Can I use the dish soap with the bleach?", shelf, null);
    expect(a.sections[0]?.kind).toBe("mix");
    expect(a.productIds).toEqual(expect.arrayContaining(["dish-blue", "dish-orange", "us-bleach"]));
  });
});

describe("appearance from the scan", () => {
  it("sizes", () => {
    expect(sizeToMl("750 ml")).toBe(750);
    expect(sizeToMl("32 FL OZ (1 QT) 946 mL")).toBe(946);
    expect(sizeToMl("1,5 L")).toBe(1500);
    expect(sizeToMl("90 FL. OZ")).toBe(2662);
    expect(sizeToMl("")).toBeNull();
  });

  it("keeps known colours and forms, drops the rest; absent → no appearance", () => {
    const r = fromRawLabel(
      {
        name: "x",
        appearance: {
          colors: ["Orange", "teal"],
          container: "flask",
          scent: "Lemon",
          size: "500 ml",
        },
      },
      "x",
    );
    expect(r.appearance).toEqual({
      colors: ["orange"],
      container: "other",
      scent: "lemon",
      sizeMl: 500,
    });
    expect(fromRawLabel({ name: "x" }, "x").appearance).toBeUndefined();
  });
});

describe("S5 regressions on a bigger shelf", () => {
  const cleanerBleach: LabelRecord = {
    ...bleach,
    id: "cleaner-bleach",
    name: "multipurpose cleaner with bleach",
    appearance: { colors: ["green"], container: "spray", scent: "", sizeMl: 946 },
  };
  const big = [bleach, cleanerBleach, sprayGlass, blueDish, orangeDish];

  it("'spray' as a verb in a safety question never drops a bleach", () => {
    const a = composeAnswer("Can I spray the glass cleaner right after the bleach?", big, null);
    expect(a.productIds).toEqual(
      expect.arrayContaining(["us-bleach", "cleaner-bleach", "us-glass"]),
    );
  });

  it("the model calling a plain question 'general care' still gets 'Which one?'", () => {
    const a = composeAnswer("How much dish soap should I use?", big, {
      intent: "general_care",
      products: [],
      chemicals: [],
      exposure: "unknown",
    });
    expect(a.sections.map((s) => s.kind)).toEqual(["choose"]);
  });

  it("the chip's re-ask is answered as the original question, about that one product", () => {
    const named = { ...orangeDish, name: "dish liquid and hand soap" };
    const a = composeAnswer(
      "How much dish soap should I use? It was the dish liquid and hand soap.",
      [bleach, blueDish, named],
      null,
    );
    expect(a.sections.map((s) => s.kind)).toEqual(["info"]);
    expect(a.productIds).toEqual(["dish-orange"]);
  });

  it("two look-alike products count as one thing named (the model's other pick is kept)", () => {
    const w1 = { ...dishUS, id: "wipes-1", name: "disinfecting wipes" };
    const w2 = { ...dishUS, id: "wipes-2", name: "disinfecting wipes" };
    const a = composeAnswer(
      "Can I use the spray after the disinfecting wipes?",
      [w1, w2, sprayGlass],
      {
        intent: "mixing",
        products: ["us-glass", "wipes-1"],
        chemicals: [],
        exposure: "unknown",
      },
    );
    expect(a.productIds).toEqual(expect.arrayContaining(["us-glass", "wipes-1", "wipes-2"]));
  });

  it("a plain question about a named product ignores the model's extra picks", () => {
    const a = composeAnswer("What is the orange dish soap good for?", big, {
      intent: "other",
      products: ["dish-orange", "dish-blue"],
      chemicals: [],
      exposure: "unknown",
    });
    expect(a.productIds).toEqual(["dish-orange"]);
  });

  it("a named chemical plus one product is a pair, even when the model picks the whole shelf", () => {
    const a = composeAnswer("Can I use rubbing alcohol with the bleach?", big, {
      intent: "mixing",
      products: big.map((r) => r.id),
      chemicals: ["hypochlorite", "alcohol"],
      exposure: "unknown",
    });
    expect(a.productIds).toEqual(expect.arrayContaining(["virtual:alcohol", "us-bleach"]));
    expect(a.productIds).not.toContain("dish-blue");
  });

  it("the model's 'mixing' on a one-product plain question gives the product's info, not 'name two'", () => {
    const a = composeAnswer("How much dish soap should I use?", [bleach, blueDish], {
      intent: "mixing",
      products: ["dish-blue"],
      chemicals: [],
      exposure: "unknown",
    });
    expect(a.sections.map((s) => s.kind)).toEqual(["info"]);
  });

  it("the model's 'general care' on a plain question about one named product stays on that product", () => {
    const a = composeAnswer("What is the orange dish soap good for?", big, {
      intent: "general_care",
      products: ["dish-orange"],
      chemicals: ["drain_cleaner"],
      exposure: "unknown",
    });
    expect(a.productIds).toEqual(["dish-orange"]);
  });
});
