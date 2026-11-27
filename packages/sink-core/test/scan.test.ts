import { describe, expect, it } from "vitest";
import { fromRawLabel, LABEL_PROMPT, LABEL_SCHEMA, signalWordFor } from "../src/index.js";

const full = {
  name: "bleach gel",
  productType: "toilet bleach gel",
  activeIngredients: ["natriumhypochloriet"],
  hazardClasses: ["hypochlorite"],
  hazardEvidence: "natriumhypochloriet",
  isDrainCleaner: false,
  signalWord: null,
  pictograms: ["GHS05", "ghs09", "GHS05", "logo"],
  hStatements: [
    {
      code: "euh206",
      original: "Let op! Niet met andere producten gebruiken.",
      language: "nl",
      english: "Warning! Do not use with other products.",
    },
    { code: "H314", original: "", language: "nl", english: "x" },
  ],
  mixingWarnings: [
    {
      original: "Kan gevaarlijke gassen (chloor) vrijkomen.",
      language: "nl",
      english: "Dangerous gases (chlorine) may be released.",
    },
    "not an object",
  ],
  firstAid: [{ original: "Do not induce vomiting.", language: "", english: "" }],
  storage: [
    {
      original: "Buiten bereik van kinderen houden.",
      language: "nl",
      english: "Keep out of reach of children.",
    },
  ],
  language: "nl",
  region: "EU",
  confidence: {
    productType: 0.9,
    activeIngredients: 95,
    hazardClasses: 0.95,
    isDrainCleaner: 0.9,
    signalWord: 0.9,
    pictograms: 1.4,
    hStatements: -1,
    mixingWarnings: "high",
    firstAid: 0.8,
    storage: 0.9,
  },
  unreadable: "",
};

describe("fromRawLabel", () => {
  it("keeps printed text and normalises codes, pictograms and confidence", () => {
    const r = fromRawLabel(full, "nl-bleach-gel");
    expect(r.id).toBe("nl-bleach-gel");
    expect(r.hazardClasses).toEqual({ value: ["hypochlorite"], confidence: 0.95 });
    expect(r.pictograms.value).toEqual(["GHS05", "GHS09"]);
    expect(r.hStatements.value).toEqual([
      expect.objectContaining({
        code: "EUH206",
        original: "Let op! Niet met andere producten gebruiken.",
      }),
    ]);
    expect(r.mixingWarnings.value).toHaveLength(1);
    expect(r.activeIngredients.confidence).toBeCloseTo(0.95);
    expect(r.pictograms.confidence).toBeCloseTo(0.014);
    expect(r.hStatements.confidence).toBe(0);
    expect(r.mixingWarnings.confidence).toBe(0);
    expect(r.region).toBe("EU");
  });

  it("fills a missing language and English meaning from the label language", () => {
    const r = fromRawLabel({ ...full, language: "en-US" }, "x");
    expect(r.firstAid.value[0]).toEqual({
      original: "Do not induce vomiting.",
      language: "en-US",
      english: "Do not induce vomiting.",
    });
  });

  it("leaves English empty for a non-English line with no meaning", () => {
    const r = fromRawLabel(
      { ...full, firstAid: [{ original: "Mond spoelen.", language: "nl" }] },
      "x",
    );
    expect(r.firstAid.value[0]?.english).toBe("");
  });

  it("turns missing or invalid hazard classes into unknown with confidence 0", () => {
    for (const hazardClasses of [[], ["chlorine"], "hypochlorite", undefined]) {
      const r = fromRawLabel({ ...full, hazardClasses }, "x");
      expect(r.hazardClasses).toEqual({ value: ["unknown"], confidence: 0 });
    }
  });

  it("dedupes classes and keeps unknown next to real ones", () => {
    const r = fromRawLabel({ ...full, hazardClasses: ["acid", "acid", "unknown"] }, "x");
    expect(r.hazardClasses.value).toEqual(["acid", "unknown"]);
  });

  it("accepts only the three US signal words", () => {
    expect(fromRawLabel({ ...full, signalWord: "danger" }, "x").signalWord.value).toBe("DANGER");
    expect(fromRawLabel({ ...full, signalWord: "POISON" }, "x").signalWord).toEqual(
      expect.objectContaining({ value: null, printed: "POISON" }),
    );
  });

  it("maps EU signal words as printed, keeping the printed word", () => {
    const r = fromRawLabel({ ...full, signalWord: "Gevaar" }, "x");
    expect(r.signalWord).toEqual(expect.objectContaining({ value: "DANGER", printed: "Gevaar" }));
    expect(signalWordFor("Waarschuwing")).toBe("WARNING");
    expect(signalWordFor("Atención:")).toBe("WARNING");
    expect(signalWordFor("CAUTION")).toBe("CAUTION");
    expect(signalWordFor(null)).toBeNull();
    expect(fromRawLabel({ ...full, signalWord: null }, "x").signalWord.printed).toBeNull();
  });

  it("survives a nearly empty object", () => {
    const r = fromRawLabel({}, "x");
    expect(r.name).toBe("unnamed product");
    expect(r.language).toBe("und");
    expect(r.region).toBe("other");
    expect(r.isDrainCleaner.value).toBe(false);
    expect(r.mixingWarnings.value).toEqual([]);
    expect(r.hStatements.value).toEqual([]);
    expect(r.productType.confidence).toBe(0);
  });

  it("rejects a non-object", () => {
    expect(() => fromRawLabel(null, "x")).toThrow();
    expect(() => fromRawLabel([], "x")).toThrow();
  });

  it("asks for printed text only and never a brand", () => {
    expect(LABEL_PROMPT).toMatch(/NEVER a brand/);
    expect(LABEL_SCHEMA.required).toContain("mixingWarnings");
    expect(LABEL_PROMPT).toMatch(/NOT alcohol: ethoxylated alcohols/);
  });
});
