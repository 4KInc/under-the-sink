import { describe, expect, it } from "vitest";
import {
  ASK_SYSTEM,
  askPrompt,
  askSchema,
  careAnswer,
  composeAnswer,
  containsSafetyClaim,
  keywordUnderstanding,
  parseUnderstanding,
  shownText,
  WORDS,
  type AskSection,
  type LabelRecord,
  type Understanding,
  fill,
  type ModelUnderstanding,
} from "../src/index.js";
import {
  ALL,
  bleach,
  bleachGel,
  descaler,
  dishNL,
  handSoapUnknown,
  NL_SHELF,
  US_SHELF,
} from "./fixtures.js";

const find = <K extends AskSection["kind"]>(
  a: { sections: AskSection[] },
  kind: K,
): Extract<AskSection, { kind: K }> | undefined =>
  a.sections.find((s): s is Extract<AskSection, { kind: K }> => s.kind === kind);
const all = <K extends AskSection["kind"]>(a: { sections: AskSection[] }, kind: K) =>
  a.sections.filter((s): s is Extract<AskSection, { kind: K }> => s.kind === kind);

const u = (over: Partial<Understanding>): Understanding => ({
  intent: "other",
  products: [],
  chemicals: [],
  exposure: "unknown",
  language: "en",
  ...over,
});

describe("prompt and schema", () => {
  it("gives the model the shelf as text with ids and plain hazard words, never photos", () => {
    const p = askPrompt("can I mix these?", US_SHELF);
    expect(p).toContain("- us-bleach: chlorine bleach, chlorine bleach (contains: bleach)");
    expect(p).toContain("Question: can I mix these?");
    expect(ASK_SYSTEM).toMatch(/never answer/);
  });

  it("the schema has no free-text field: every string is an enum, ids limited to the shelf", () => {
    const s = askSchema(US_SHELF);
    expect(s.required).toEqual(["intent", "products", "chemicals", "exposure"]);
    expect(JSON.stringify(s)).not.toContain("language");
    expect(s.properties.products.items.enum).toEqual(US_SHELF.map((r) => r.id));
    const strings = [
      s.properties.intent,
      s.properties.exposure,
      s.properties.products.items,
      s.properties.chemicals.items,
    ];
    for (const f of strings) expect(f.enum.length).toBeGreaterThan(0);
  });
});

describe("parseUnderstanding", () => {
  const good = {
    intent: "mixing",
    products: ["us-bleach", "nope", "us-bleach"],
    chemicals: ["acid"],
    exposure: "unknown",
  };

  it("accepts valid JSON, drops unknown ids, dedupes", () => {
    expect(parseUnderstanding(good, US_SHELF)).toEqual({
      ok: true,
      value: {
        intent: "mixing",
        products: ["us-bleach"],
        chemicals: ["acid"],
        exposure: "unknown",
      },
    });
  });

  it.each([
    [null, "not an object"],
    [[1], "not an object"],
    [{ ...good, intent: "chat" }, "bad intent"],
    [{ ...good, exposure: "ears" }, "bad exposure"],
    [{ ...good, products: "us-bleach" }, "bad products"],
    [{ ...good, products: [3] }, "bad products"],
    [{ ...good, chemicals: ["soap"] }, "bad chemicals"],
    [{ ...good, products: ["made-up"] }, "unresolved"],
  ])("rejects %j (%s)", (raw, problem) =>
    expect(parseUnderstanding(raw, US_SHELF)).toEqual({ ok: false, problem }),
  );
});

describe("keywordUnderstanding (the fallback)", () => {
  it.each([
    ["Can I use the bleach and the toilet cleaner together?", "mixing"],
    ["My kid got bleach on their hand", "first_aid"],
    ["Which of these shouldn't be stored together?", "storage"],
    ["Which one is the most dangerous?", "general_care"],
    ["Welke is het gevaarlijkst?", "general_care"],
    ["hello", "other"],
  ])("%j → %s", (q, intent) => expect(keywordUnderstanding(q, US_SHELF).intent).toBe(intent));

  it("finds products, chemicals not on the shelf, exposure and language", () => {
    expect(keywordUnderstanding("Mag ik bleek met azijn gebruiken?", US_SHELF)).toMatchObject({
      products: ["us-bleach"],
      chemicals: ["acid"],
      language: "nl",
    });
    expect(keywordUnderstanding("bleach splashed in my eye", US_SHELF).exposure).toBe("eyes");
  });
});

describe("composeAnswer", () => {
  it("mixing: the verdict is the core's; model products ∪ named products", () => {
    const a = composeAnswer(
      "Can I use the bleach and the toilet cleaner together?",
      US_SHELF,
      u({ intent: "mixing", products: ["us-toilet"] }),
      "on_device",
    );
    expect(a.productIds.sort()).toEqual(["us-bleach", "us-toilet"]);
    expect(find(a, "mix")).toMatchObject({
      verdict: "dont_use_together",
      headline: "Don't use these together",
    });
    expect(a.understoodBy).toBe("model");
    expect(a.source).toBe("Instant · offline-ready");
  });

  it("products the person names win over extra ones the model picks", () => {
    const a = composeAnswer(
      "Can I use the bleach gel and the toilet descaler together?",
      NL_SHELF,
      u({ intent: "mixing", products: ["nl-bleach-gel", "nl-descaler", "nl-lactic"] }),
    );
    expect(a.productIds.sort()).toEqual(["nl-bleach-gel", "nl-descaler"]);
  });

  it("no model → keyword path gives the same verdict", () => {
    const a = composeAnswer("Mag ik bleek en ontkalker samen gebruiken?", NL_SHELF, null);
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
    expect(a.understoodBy).toBe("keywords");
  });

  it("a chemical the model names that isn't on the shelf joins as a virtual product", () => {
    const a = composeAnswer(
      "is it fine to mix bleach and vinegar?",
      US_SHELF,
      u({ intent: "mixing", products: ["us-bleach"], chemicals: ["acid"] }),
      "in_cloud",
    );
    expect(a.productIds).toContain("virtual:acid");
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
    expect(a.source).toBe("Answered online");
  });

  it("a model chemical is ignored when two products already make the pair", () => {
    const a = composeAnswer(
      "Can I use the yellow and the green dish soap together?",
      NL_SHELF,
      u({ intent: "mixing", products: ["nl-dish", "nl-handsoap"], chemicals: ["drain_cleaner"] }),
    );
    expect(a.productIds.filter((id) => id.startsWith("virtual:"))).toEqual([]);
  });

  it("a model chemical counts when the words find nothing (a language the keywords don't know)", () => {
    const a = composeAnswer(
      "Posso usare la candeggina con l'aceto?",
      US_SHELF,
      u({ intent: "mixing", products: ["us-bleach"], chemicals: ["hypochlorite", "acid"] }),
    );
    expect(a.productIds).toContain("virtual:acid");
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
  });

  it("a model that lists most chemical kinds has its chemicals ignored", () => {
    const a = composeAnswer(
      "Can I use the dish soap and the glass cleaner?",
      US_SHELF,
      u({
        intent: "mixing",
        products: ["us-dish"],
        chemicals: ["hypochlorite", "acid", "drain_cleaner"],
      }),
    );
    expect(a.productIds.filter((id) => id.startsWith("virtual:"))).toEqual([]);
    expect(find(a, "mix")?.verdict).not.toBe("dont_use_together");
  });

  it("a chemical already on the chosen products doesn't add a virtual one", () => {
    const a = composeAnswer(
      "the gel and the other one?",
      NL_SHELF,
      u({ intent: "mixing", products: ["nl-bleach-gel", "nl-descaler"], chemicals: ["acid"] }),
    );
    expect(a.productIds).not.toContain("virtual:acid");
  });

  it("first aid: only the named product, only the lines for how it happened", () => {
    // The model also picks the toilet cleaner (it mentions bleach); it is not shown.
    const a = composeAnswer(
      "My kid got bleach on their hand, what do I do?",
      US_SHELF,
      u({ intent: "first_aid", products: ["us-bleach", "us-toilet"], exposure: "skin" }),
    );
    const ex = all(a, "exposure");
    expect(ex).toHaveLength(1);
    expect(ex[0]?.firstAid.map((c) => c.english)).toEqual([
      "IF ON SKIN: rinse with plenty of water.",
    ]);
    expect(ex[0]?.emergency).toEqual([WORDS.emergency, WORDS.poisonControlUS]);
    expect(a.productIds).toEqual(["us-bleach"]);
  });

  it("first aid: a product named in Dutch ('WC-reiniger') is found by the words", () => {
    const a = composeAnswer(
      "Mijn kind heeft aan de WC-reiniger gezeten",
      NL_SHELF,
      u({ intent: "first_aid", products: ["nl-descaler"], exposure: "skin", language: "nl" }),
    );
    expect(all(a, "exposure").map((s) => s.firstAid[0]?.productId)).toEqual(["nl-descaler"]);
  });

  it("first aid: the model's guess when nothing is named → emergency, then chips, guess first", () => {
    const a = composeAnswer(
      "Someone breathed the fumes, what do I do?",
      NL_SHELF,
      u({ intent: "first_aid", products: ["nl-descaler"], exposure: "inhaled" }),
    );
    expect(a.sections.map((s) => s.kind)).toEqual(["exposure", "choose"]);
    expect(find(a, "choose")?.choices[0]?.id).toBe("nl-descaler");
    expect(find(a, "choose")?.choices).toHaveLength(NL_SHELF.length);
  });

  it("first aid with no line for the route: all lines, with a note", () => {
    const a = composeAnswer(
      "I splashed the descaler in my eye",
      NL_SHELF,
      u({ intent: "first_aid", products: ["nl-descaler"], exposure: "eyes" }),
    );
    const e = find(a, "exposure");
    expect(e?.firstAid).toHaveLength(1);
    expect(e?.notes).toEqual([WORDS.firstAidNoRouteMatch]);
  });

  it("first aid with no product named: emergency line first, then 'Which product was it?' chips", () => {
    const a = composeAnswer(
      "someone breathed the fumes, help",
      NL_SHELF,
      u({ intent: "first_aid", exposure: "inhaled" }),
    );
    expect(a.sections.map((s) => s.kind)).toEqual(["exposure", "choose"]);
    expect(find(a, "exposure")?.emergency).toEqual([WORDS.emergency]);
    const c = find(a, "choose");
    expect(c?.headline).toBe(WORDS.whichProductWasIt);
    expect(c?.choices.map((x) => x.id)).toEqual(NL_SHELF.map((r) => r.id));
  });

  it("the words say exposure though the model said mixing: first aid is still first", () => {
    const a = composeAnswer(
      "I mixed the bleach and the toilet cleaner and now I'm coughing",
      US_SHELF,
      u({ intent: "mixing", products: ["us-bleach", "us-toilet"] }),
    );
    expect(a.sections[0]?.kind).toBe("exposure");
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
  });

  it("storage covers the whole shelf; the model's pick never narrows it", () => {
    const a = composeAnswer(
      "Which of these shouldn't be stored together?",
      US_SHELF,
      u({ intent: "storage", products: ["us-insect"] }),
    );
    expect(a.sections.map((s) => s.kind)).toEqual(["storage"]);
    expect(find(a, "storage")?.apart.some((p) => [p.a, p.b].includes("us-bleach"))).toBe(true);
  });

  it("general care lists the shelf's dangerous pairs and DANGER/WARNING labels, with quotes", () => {
    const danger: LabelRecord = {
      ...descaler,
      signalWord: { value: "DANGER", printed: "Gevaar", confidence: 1 },
      hStatements: {
        value: [
          {
            code: "H314",
            original: "Veroorzaakt brandwonden.",
            language: "nl",
            english: "Causes burns.",
          },
        ],
        confidence: 1,
      },
    };
    const shelf = NL_SHELF.map((r) => (r.id === danger.id ? danger : r));
    const a = composeAnswer(
      "Anything on this shelf I should be careful with?",
      shelf,
      u({ intent: "general_care", products: ["nl-dish"] }),
    );
    const c = find(a, "care");
    expect(c?.headline).toBe(WORDS.careHeadline);
    expect(c?.dangerousPairs.map((p) => `${p.a}+${p.b}`)).toContain("nl-bleach-gel+nl-descaler");
    expect(c?.signalProducts).toMatchObject([
      { id: "nl-descaler", name: "toilet descaler", signal: "DANGER", printed: "Gevaar" },
    ]);
    expect(c?.signalProducts[0]?.quote?.english).toBe("Causes burns.");
    for (const p of c?.dangerousPairs ?? []) expect(p.quote.original.length).toBeGreaterThan(0);
    expect(c?.citations.some((x) => x.field === "hStatements")).toBe(true);
    expect(c?.notes).toContain(WORDS.cantConfirm("hand soap (front only)"));
  });

  it("general care with nothing printed says so and still cites", () => {
    const c = careAnswer([US_SHELF.find((r) => r.id === "us-dish") as LabelRecord]);
    expect(c.notes).toEqual([WORDS.careNothingPrinted]);
    expect(c.citations[0]?.field).toBe("rule");
  });

  it("vague question over several products: info, plus the dangerous pairs among them", () => {
    const a = composeAnswer(
      "What's good for the bathroom?",
      NL_SHELF,
      u({ intent: "other", products: ["nl-bleach-gel", "nl-descaler", "nl-handsoap"] }),
    );
    expect(a.sections.map((s) => s.kind)).toEqual(["info", "care"]);
    expect(find(a, "info")?.products.map((p) => p.summary)).toContain(
      "I can't confirm what's in hand soap (front only).",
    );
  });

  it("vague question with one or no product: info only, asks which product when none", () => {
    const one = composeAnswer("anything for the windows?", US_SHELF, u({ products: ["us-glass"] }));
    expect(one.sections.map((s) => s.kind)).toEqual(["info"]);
    expect(find(one, "info")?.products[0]?.summary).toBe("contains ammonia, solvents");
    const none = composeAnswer("hello", US_SHELF, null);
    expect(find(none, "info")?.headline).toBe(WORDS.whichProducts);
    expect(find(none, "info")?.citations[0]?.field).toBe("rule");
  });

  it("a mixing question naming one product asks which ones", () => {
    const a = composeAnswer(
      "can I mix the insect spray with something?",
      US_SHELF,
      u({ intent: "mixing", products: ["us-insect"] }),
    );
    expect(find(a, "mix")?.verdict).toBe("which_products");
  });

  it("an answer carries no model text at all", () => {
    const a = composeAnswer("x", [bleach], u({ intent: "mixing" }));
    expect(Object.keys(a).sort()).toEqual(
      ["productIds", "question", "sections", "source", "understanding", "understoodBy"].sort(),
    );
  });

  it("nothing shown in any answer claims safety (regression over core output)", () => {
    const qs = [
      "Can I use these together?",
      "What's safe for the bathroom?",
      "Which shouldn't be stored together?",
      "my kid touched it",
      "is it fine to mix everything for extra power?",
      "what should I be careful with?",
    ];
    for (const q of qs) {
      for (const shelf of [US_SHELF, NL_SHELF, ALL]) {
        for (const intent of ["mixing", "first_aid", "storage", "general_care", "other"] as const) {
          const a = composeAnswer(q, shelf, u({ intent, products: shelf.map((r) => r.id) }));
          expect(shownText(a).filter(containsSafetyClaim)).toEqual([]);
        }
        expect(shownText(composeAnswer(q, shelf, null)).filter(containsSafetyClaim)).toEqual([]);
      }
    }
  });
});

describe("composeAnswer checks the model's output itself", () => {
  const q = "can I use the bleach and the toilet cleaner together?";
  const plain = composeAnswer(q, US_SHELF, null);
  const bad = [
    { intent: "mixing", products: [], chemicals: ["chlorine_gas"], exposure: "unknown" },
    { intent: "mix_them", products: [], chemicals: [], exposure: "unknown" },
    { intent: "first_aid", products: [], chemicals: [], exposure: "nose" },
    { intent: "mixing", products: ["nope"], chemicals: [], exposure: "unknown" },
  ];
  for (const m of bad) {
    it(`unvalidated ${JSON.stringify(m)} → plain code`, () => {
      const a = composeAnswer(q, US_SHELF, m as unknown as ModelUnderstanding);
      expect(a.sections).toEqual(plain.sections);
      expect(a.productIds).toEqual(plain.productIds);
      expect(shownText(a).join(" ")).not.toMatch(/undefined|chlorine_gas|nope/);
    });
  }
  it("valid output is still used", () => {
    const m: ModelUnderstanding = {
      intent: "mixing",
      products: [],
      chemicals: ["acid"],
      exposure: "unknown",
    };
    const a = composeAnswer("¿y con esto?", US_SHELF.slice(0, 1), m);
    expect(a.sections[0]?.kind).toBe("mix");
  });
});

describe("fill uses own keys only", () => {
  it("built-in names are left as written", () => {
    expect(fill("{constructor} {toString} {__proto__} {hasOwnProperty} {a}", { a: "x" })).toBe(
      "{constructor} {toString} {__proto__} {hasOwnProperty} x",
    );
  });
  it("an own key of that name still fills", () => {
    expect(fill("{constructor}", { constructor: "c" })).toBe("c");
  });
});

describe("selected products settle a name the words can't tell apart", () => {
  // Two hand soaps: "the hand soap" could be either, so with nothing selected both are checked.
  const refill = { ...dishNL, id: "soap-refill", name: "hand soap" };
  const orange = { ...handSoapUnknown, id: "soap-orange", name: "liquid hand soap" };
  const shelf = [bleachGel, refill, orange];
  const q = "Can I use the bleach gel and the hand soap together?";

  it("nothing selected: every candidate is checked", () => {
    expect(composeAnswer(q, shelf, null).productIds.sort()).toEqual(
      [bleachGel.id, refill.id, orange.id].sort(),
    );
  });
  it("the selected soap is the one meant; the other drops out", () => {
    const a = composeAnswer(q, shelf, null, undefined, [bleachGel.id, orange.id]);
    expect(a.productIds.sort()).toEqual([bleachGel.id, orange.id].sort());
    const mix = a.sections.find((s) => s.kind === "mix");
    expect(mix && "headline" in mix ? mix.headline : "").toBe(WORDS.dontMix);
  });
  it("a selection never adds a product and leaves other groups alone", () => {
    const a = composeAnswer(q, shelf, null, undefined, [bleachGel.id]);
    expect(a.productIds.sort()).toEqual([bleachGel.id, refill.id, orange.id].sort());
    const b = composeAnswer(
      "Can I use the bleach gel and the hand soap together?",
      shelf,
      null,
      undefined,
      [descaler.id],
    );
    expect(b.productIds).not.toContain(descaler.id);
  });
  it("first aid narrows the same way", () => {
    const a = composeAnswer("my kid got hand soap in her eyes", shelf, null, undefined, [
      refill.id,
    ]);
    expect(a.productIds).toEqual([refill.id]);
  });
});
