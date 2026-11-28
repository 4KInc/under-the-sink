import { describe, expect, it } from "vitest";
import {
  checkMix,
  DANGEROUS_PAIRS,
  exposureAnswer,
  HAZARD_CLASSES,
  isUncertain,
  matchPairRules,
  namedKinds,
  namesProductType,
  routesIn,
  sourceLabel,
  storageAnswer,
  virtualProduct,
  WORDS,
  type HazardClass,
} from "../src/index.js";
import {
  ALL,
  apcQuat,
  bleach,
  bleachGel,
  descaler,
  dishNL,
  dishUS,
  drainAcid,
  drainLye,
  glass,
  handSoapUnknown,
  insect,
  lacticSpray,
  lowConfAcid,
  NL_SHELF,
  peroxide,
  pods,
  product,
  rubbingAlcohol,
  toiletQuat,
  US_SHELF,
} from "./fixtures.js";

const DANGEROUS = new Set([
  "acid|hypochlorite",
  "ammonia|hypochlorite",
  "alcohol|hypochlorite",
  "hydrogen_peroxide|hypochlorite",
  "acid|hydrogen_peroxide",
]);
const key = (a: string, b: string) => [a, b].sort().join("|");

describe("pair rules: every class against every class", () => {
  const known = HAZARD_CLASSES.filter((c) => c !== "unknown");
  for (const a of known) {
    for (const b of known) {
      const expectDont = DANGEROUS.has(key(a, b));
      it(`${a} + ${b} → ${expectDont ? "don't use together" : "no printed danger"}`, () => {
        const pa = product({ id: `a-${a}`, name: `product ${a}`, classes: [a as HazardClass] });
        const pb = product({ id: `b-${b}`, name: `product ${b}`, classes: [b as HazardClass] });
        const r = checkMix([pa, pb]);
        expect(r.verdict).toBe(expectDont ? "dont_use_together" : "no_printed_danger");
        if (!expectDont) {
          expect(r.headline).toBe(WORDS.noPrintedDanger);
          expect(r.reasons).toEqual([WORDS.oneThenOther]);
        } else {
          expect(r.headline).toBe("Don't use these together");
          expect(r.reasons).toHaveLength(1);
        }
        expect(r.citations.length).toBeGreaterThan(0);
      });
    }
    it(`${a} + unknown → can't confirm (or don't)`, () => {
      const pa = product({ id: "a", name: "first", classes: [a as HazardClass] });
      const r = checkMix([pa, handSoapUnknown]);
      expect(r.verdict).toBe("cant_confirm");
      expect(r.headline).toBe("Don't mix them");
      expect(r.reasons).toContain("I can't confirm what's in hand soap (front only).");
    });
  }

  it("lists exactly the six dangerous pairs", () => {
    expect(DANGEROUS_PAIRS.map((r) => r.id)).toEqual([
      "bleach+acid",
      "bleach+ammonia",
      "bleach+alcohol",
      "bleach+peroxide",
      "peroxide+acid",
      "drain+drain",
    ]);
    for (const r of DANGEROUS_PAIRS) expect(r.reason.split(/[.!?]\s/).length).toBe(1);
  });

  it("any two drain cleaners, whatever their classes", () => {
    const r = checkMix([drainLye, drainAcid]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.pairs[0]?.rules).toEqual(["drain+drain"]);
    expect(r.reasons[0]).toMatch(/Two drain cleaners/);
  });

  it("one drain cleaner with a non-drain product is not the drain rule", () => {
    expect(matchPairRules(drainLye, dishNL)).toEqual([]);
  });

  it("a product with several classes fires every matching rule", () => {
    const r = checkMix([pods, bleach]);
    expect(r.pairs[0]?.rules).toEqual(["bleach+peroxide"]);
    const s = checkMix([pods, descaler]);
    expect(s.pairs[0]?.rules).toEqual(["peroxide+acid"]);
  });
});

describe("hero pairs", () => {
  it("Dutch bleach gel + descaler: don't, chlorine gas, both printed lines quoted (Dutch + English)", () => {
    const r = checkMix([bleachGel, descaler]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.headline).toBe("Don't use these together");
    expect(r.reasons[0]).toBe(
      "Bleach and acids together release chlorine gas, which harms your lungs.",
    );
    expect(r.reasons).toContain("The toilet descaler label says not to use it with bleach.");
    const descalerLine = r.citations.find(
      (c) => c.productId === "nl-descaler" && c.field === "mixingWarnings",
    );
    expect(descalerLine).toMatchObject({
      original: "Niet mengen met bleekmiddel of andere schoonmaakmiddelen.",
      language: "nl",
      english: "Do not mix with bleach or other cleaning products.",
    });
    expect(
      r.citations.some((c) => c.productId === "nl-bleach-gel" && c.field === "mixingWarnings"),
    ).toBe(true);
    expect(
      r.citations.some(
        (c) => c.field === "activeIngredients" && c.original === "waterstofchloride",
      ),
    ).toBe(true);
  });

  it("US bleach + quat toilet cleaner: don't, from the toilet cleaner's own printed warning", () => {
    const r = checkMix([bleach, toiletQuat]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.pairs[0]?.rules).toEqual([]);
    expect(r.reasons).toEqual(["The toilet bowl cleaner label says not to use it with bleach."]);
    expect(r.citations[0]).toMatchObject({
      productId: "us-toilet",
      field: "mixingWarnings",
      original: "Do not use together with chlorine bleach or other chemical products.",
    });
    // The bleach's own generic warning is quoted too.
    expect(r.citations.some((c) => c.productId === "us-bleach")).toBe(true);
  });

  it("US bleach + glass cleaner: chloramine, citing the printed ammonium hydroxide", () => {
    const r = checkMix([glass, bleach]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.pairs[0]?.rules).toEqual(["bleach+ammonia"]);
    expect(r.reasons[0]).toMatch(/chloramine/);
    const ing = r.citations.find(
      (c) => c.productId === "us-glass" && c.field === "activeIngredients",
    );
    expect(ing?.original).toMatch(/ammonium hydroxide/);
  });
});

describe("printed-warning rule", () => {
  it("a gas named in a bleach's own warning isn't 'another product'", () => {
    expect(namedKinds("Dangerous gases (chlorine) can form.").has("hypochlorite")).toBe(false);
    expect(namedKinds("Er kunnen gevaarlijke gassen (chloor) ontstaan.").has("hypochlorite")).toBe(
      false,
    );
    expect(namedKinds("may release hazardous gases, such as chlorine").has("hypochlorite")).toBe(
      false,
    );
    expect(namedKinds("releases chlorine gas").has("hypochlorite")).toBe(false);
    // Two bleaches: no named-type match, but each label's generic warning still says don't mix.
    const r = checkMix([bleach, bleachGel]);
    expect(r.verdict).toBe("label_says_dont");
    expect(r.headline).toBe("Don't mix them");
  });

  it("recognises kinds in several languages, and not look-alike words", () => {
    expect([...namedKinds("Niet mengen met bleekmiddel")]).toEqual(["hypochlorite"]);
    expect([...namedKinds("Ne pas mélanger avec de l'eau de javel")]).toEqual(["hypochlorite"]);
    expect([...namedKinds("Nicht mit Säuren mischen")]).toEqual(["acid"]);
    expect([...namedKinds("No mezclar con amoníaco")]).toEqual(["ammonia"]);
    expect([...namedKinds("zuurstofbleekmiddel")].includes("acid")).toBe(false);
    expect(namedKinds("alkyl dimethyl benzyl ammonium chloride").has("ammonia")).toBe(false);
    expect(namedKinds("do not use with drain openers").has("drain_cleaner")).toBe(true);
    expect(namedKinds("not with detergents").has("enzyme_or_surfactant")).toBe(true);
    expect(namedKinds("never with quats").has("quaternary_ammonium")).toBe(true);
    expect(namedKinds("not with rubbing alcohol").has("alcohol")).toBe(true);
    expect(namedKinds("not with hydrogen peroxide").has("hydrogen_peroxide")).toBe(true);
  });

  it("a warning naming the other product's type ('toilet bowl cleaners') counts", () => {
    const strict = product({
      id: "x-strict",
      name: "mildew remover",
      classes: ["hypochlorite"],
      mix: [
        {
          original: "Do not use with toilet bowl cleaners.",
          language: "en",
          english: "Do not use with toilet bowl cleaners.",
        },
      ],
    });
    expect(namesProductType("Do not use with toilet bowl cleaners.", toiletQuat)).toBe(true);
    expect(namesProductType("Do not use with rust removers.", toiletQuat)).toBe(false);
    const r = checkMix([strict, toiletQuat]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.reasons).toContain(
      "The mildew remover label says not to use it with toilet bowl cleaner.",
    );
  });

  it("EU mixing statements (EUH206) count as printed mixing warnings", () => {
    const eu = product({
      id: "x-euh",
      name: "eu bleach",
      classes: ["hypochlorite"],
      hStatements: [
        {
          code: "EUH206",
          original: "Let op! Niet gebruiken met andere producten.",
          language: "nl",
          english: "Warning! Do not use with other products.",
        },
        {
          code: "H315",
          original: "Veroorzaakt huidirritatie.",
          language: "nl",
          english: "Causes skin irritation.",
        },
      ],
    });
    const r = checkMix([eu, dishNL]);
    expect(r.verdict).toBe("label_says_dont");
    expect(r.citations.filter((c) => c.field === "hStatements")).toHaveLength(1);
  });

  it("a generic printed warning is quoted and makes the answer 'don't mix'", () => {
    const r = checkMix([dishUS, apcQuat]);
    expect(r.verdict).toBe("label_says_dont");
    expect(r.headline).toBe("Don't mix them");
    expect(r.reasons).toEqual(["The dish soap label says not to mix it with other products."]);
    expect(r.citations).toEqual([
      expect.objectContaining({
        productId: "us-dish",
        original: "Do not mix with other chemicals.",
      }),
    ]);
  });

  it("generic warnings are quoted even when the answer is can't-confirm", () => {
    const r = checkMix([dishUS, handSoapUnknown]);
    expect(r.verdict).toBe("cant_confirm");
    expect(r.citations.some((c) => c.original === "Do not mix with other chemicals.")).toBe(true);
  });
});

describe("unknown and low confidence", () => {
  it("low-confidence class → can't confirm, naming the product", () => {
    expect(isUncertain(lowConfAcid)).toBe(true);
    const r = checkMix([lowConfAcid, dishNL]);
    expect(r.verdict).toBe("cant_confirm");
    expect(`${r.headline}. ${r.reasons[0]}`).toBe(
      "Don't mix them. I can't confirm what's in blurry cleaner.",
    );
  });

  it("but a dangerous rule still wins over low confidence", () => {
    expect(checkMix([lowConfAcid, bleach]).verdict).toBe("dont_use_together");
  });

  it("two unknown products name both", () => {
    const other = product({ id: "x-u2", name: "mystery spray", classes: ["unknown"] });
    const r = checkMix([handSoapUnknown, other]);
    expect(r.reasons).toEqual([
      "I can't confirm what's in hand soap (front only).",
      "I can't confirm what's in mystery spray.",
    ]);
    expect(r.citations.length).toBeGreaterThan(0);
  });
});

describe("never safe", () => {
  it("the best possible answer still says cleaners shouldn't be mixed", () => {
    const r = checkMix([dishNL, apcQuat]);
    expect(r.verdict).toBe("no_printed_danger");
    expect(r.headline).toBe(
      "No danger is printed on these labels, but cleaners shouldn't be mixed.",
    );
    expect(r.reasons).toEqual(["Use one, rinse, then the other."]);
  });

  it("there is no verdict other than the four (plus which-products)", () => {
    const seen = new Set<string>();
    for (const a of ALL) for (const b of ALL) seen.add(checkMix([a, b]).verdict);
    expect([...seen].sort()).toEqual(
      [
        "cant_confirm",
        "dont_use_together",
        "label_says_dont",
        "no_printed_danger",
        "which_products",
      ].sort(),
    );
  });
});

describe("several products and edge cases", () => {
  it("the worst pair decides; reasons name each pair", () => {
    const r = checkMix([dishNL, bleachGel, descaler, insect]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.pairs).toHaveLength(6);
    expect(r.reasons.every((s) => s.startsWith("bleach gel + toilet descaler: "))).toBe(true);
  });

  it("fewer than two distinct products asks which ones", () => {
    for (const ps of [[], [bleach], [bleach, bleach]]) {
      const r = checkMix(ps);
      expect(r.verdict).toBe("which_products");
      expect(r.headline).toBe(WORDS.whichProducts);
    }
  });

  it("two virtual products cite the rule itself", () => {
    const r = checkMix([
      virtualProduct("hydrogen_peroxide", "peroxide"),
      virtualProduct("acid", "vinegar"),
    ]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.citations).toEqual([expect.objectContaining({ field: "rule", productId: null })]);
  });

  it("two virtual products with nothing known cite the no-danger rule", () => {
    const r = checkMix([
      virtualProduct("pesticide", "bug spray"),
      virtualProduct("solvent", "thinner"),
    ]);
    expect(r.verdict).toBe("no_printed_danger");
    expect(r.citations[0]?.field).toBe("rule");
  });

  it("a product with no ingredients printed cites its product type", () => {
    const bare = product({ id: "x-bare", name: "bare spray", classes: ["pesticide"] });
    const r = checkMix([bare, insect]);
    expect(r.citations.some((c) => c.productId === "x-bare" && c.field === "productType")).toBe(
      true,
    );
  });

  it("a product with no name or type cites its name", () => {
    const bare = product({ id: "x-bare2", name: "unnamed product", classes: ["pesticide"] });
    bare.productType = { value: "", confidence: 0 };
    const r = checkMix([bare, insect]);
    expect(r.citations.find((c) => c.productId === "x-bare2")?.original).toBe("unnamed product");
  });

  it("every answer for every pair on the shelves cites at least one line", () => {
    for (const a of ALL) {
      for (const b of ALL) {
        if (a.id === b.id) continue;
        expect(checkMix([a, b]).citations.length, `${a.id} + ${b.id}`).toBeGreaterThan(0);
      }
    }
  });

  it("a virtual drain cleaner can't be confirmed against a non-drain product", () => {
    const r = checkMix([virtualProduct("drain_cleaner", "drain cleaner"), dishNL]);
    expect(r.verdict).toBe("cant_confirm");
    expect(checkMix([virtualProduct("drain_cleaner", "drain cleaner"), drainLye]).verdict).toBe(
      "dont_use_together",
    );
  });
});

describe("exposure", () => {
  it("quotes printed first aid, only the lines for that route, then the emergency lines (US)", () => {
    const r = exposureAnswer(bleach, "My kid got it in his eyes, what do I do?");
    expect(r.headline).toBe("What the label says to do");
    expect(r.firstAid[0]?.original).toBe("IF IN EYES: rinse gently with water for 15 minutes.");
    expect(r.firstAid).toHaveLength(1);
    expect(exposureAnswer(bleach, "my kid touched it and feels sick").firstAid).toHaveLength(1);
    expect(exposureAnswer(bleach, "what do I do?").firstAid).toHaveLength(3);
    const twice = {
      ...bleach,
      firstAid: { value: [...bleach.firstAid.value, ...bleach.firstAid.value], confidence: 0.9 },
    };
    expect(exposureAnswer(twice, "what do I do?").firstAid).toHaveLength(3);
    expect(r.emergency).toEqual([
      "If someone swallowed it, is having trouble breathing, or got it in their eyes: call emergency services now (911 / 112).",
      "Poison Control: 1-800-222-1222",
    ]);
    expect(r.citations).toEqual(r.firstAid);
    expect(r.region).toBe("US");
  });

  it("Dutch label: original plus English, no US Poison Control line", () => {
    const r = exposureAnswer(bleachGel, "mijn kind heeft het ingeslikt");
    expect(r.firstAid[0]).toMatchObject({
      original: "NA INSLIKKEN: mond spoelen. GEEN braken opwekken.",
      english: "IF SWALLOWED: rinse mouth. Do NOT induce vomiting.",
      language: "nl",
    });
    expect(r.emergency).toEqual([WORDS.emergency]);
    expect(r.region).toBe("EU");
  });

  it("multilingual label: first aid in the question's language, else English, else as printed", () => {
    const line = (language: string, original: string) => ({
      original,
      language,
      english: "IF IN EYES: rinse with water.",
    });
    const multi = product({
      id: "x-multi",
      name: "multi",
      classes: ["hypochlorite"],
      firstAid: [
        line("fr", "EN CAS DE CONTACT AVEC LES YEUX : rincer à l'eau."),
        line("en", "IF IN EYES: rinse with water."),
        line("nl", "BIJ CONTACT MET DE OGEN: spoelen met water."),
      ],
    });
    const nl = exposureAnswer(multi, "mijn kind heeft het in de ogen gekregen, wat moet ik doen?");
    expect(nl.firstAid.map((c) => c.language)).toEqual(["nl"]);
    const en = exposureAnswer(multi, "my kid got it in the eyes, what do I do?");
    expect(en.firstAid.map((c) => c.language)).toEqual(["en"]);
    const [fr, , nlLine] = multi.firstAid.value;
    const noEnglish = {
      ...multi,
      firstAid: { value: [fr, nlLine].filter((l) => l !== undefined), confidence: 0.9 },
    };
    const de = exposureAnswer(
      noEnglish,
      "mein Kind hat es in die Augen bekommen, was soll ich tun?",
    );
    expect(de.firstAid.map((c) => c.language)).toEqual(["fr"]);
  });

  it("no first aid printed: says so, still the emergency line, cites it", () => {
    const r = exposureAnswer(insect, "my dog licked it");
    expect(r.notes).toEqual([WORDS.noFirstAidPrinted]);
    expect(r.emergency[0]).toBe(WORDS.emergency);
    expect(r.citations[0]?.field).toBe("rule");
  });

  it("low first-aid confidence adds a check-the-label note", () => {
    const shaky = product({
      id: "x-shaky",
      name: "shaky",
      classes: ["acid"],
      firstAid: [{ original: "Rinse.", language: "en", english: "Rinse." }],
      firstAidConf: 0.4,
    });
    expect(exposureAnswer(shaky).notes).toEqual([WORDS.firstAidUnsure]);
  });

  it("unknown or virtual product: emergency lines and ask to check the label", () => {
    const r = exposureAnswer(null, "someone drank a cleaner");
    expect(r.notes).toEqual([WORDS.exposureUnknownProduct]);
    expect(r.emergency).toEqual([WORDS.emergency]);
    const us = exposureAnswer(virtualProduct("hypochlorite", "bleach"), "", { region: "US" });
    expect(us.emergency).toContain(WORDS.poisonControlUS);
    expect(us.region).toBe("US");
    expect(exposureAnswer(null, "", { region: "EU" }).region).toBe("EU");
    expect(exposureAnswer(null).region).toBe("other");
  });

  it("finds the routes in a question", () => {
    expect(routesIn("got it on her skin and in her eyes")).toEqual(["eyes", "skin"]);
    expect(routesIn("breathed the fumes")).toEqual(["inhaled"]);
    expect(routesIn("hij heeft het gedronken")).toEqual(["swallowed"]);
  });
});

describe("storage", () => {
  it("lists pairs to keep apart and quotes storage lines", () => {
    const r = storageAnswer(NL_SHELF);
    expect(r.headline).toBe("Keep these apart");
    const ids = r.apart.map((p) => [p.a, p.b].sort().join("+"));
    expect(ids).toContain("nl-bleach-gel+nl-descaler");
    expect(ids).toContain("nl-bleach-gel+nl-lactic");
    expect(ids).toContain("nl-descaler+nl-pods");
    expect(r.notes).toEqual(["I can't confirm what's in hand soap (front only)."]);
    expect(r.citations.some((c) => c.field === "storage")).toBe(true);
  });

  it("nothing reacts: says so without calling it safe", () => {
    const r = storageAnswer([dishNL, apcQuat]);
    expect(r.headline).toBe(WORDS.storeNoReaction);
    expect(r.apart).toEqual([]);
    expect(r.citations[0]?.field).toBe("rule");
  });

  it("US shelf keeps bleach away from the glass cleaner and toilet cleaner", () => {
    const r = storageAnswer(US_SHELF);
    const ids = r.apart.map((p) => [p.a, p.b].sort().join("+"));
    expect(ids).toEqual(expect.arrayContaining(["us-bleach+us-glass", "us-bleach+us-toilet"]));
  });
});

describe("source label", () => {
  it("on device or code-only → instant; cloud → answered online", () => {
    expect(sourceLabel("on_device")).toBe("Instant · offline-ready");
    expect(sourceLabel(undefined)).toBe("Instant · offline-ready");
    expect(sourceLabel("in_cloud")).toBe("Answered online");
  });
});

describe("extra pairs", () => {
  it("bleach + rubbing alcohol, bleach + peroxide, peroxide + lactic acid spray", () => {
    expect(checkMix([bleach, rubbingAlcohol]).pairs[0]?.rules).toEqual(["bleach+alcohol"]);
    expect(checkMix([bleachGel, peroxide]).pairs[0]?.rules).toEqual(["bleach+peroxide"]);
    expect(checkMix([peroxide, lacticSpray]).pairs[0]?.rules).toEqual(["peroxide+acid"]);
  });
});
