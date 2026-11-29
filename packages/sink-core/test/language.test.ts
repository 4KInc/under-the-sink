import { describe, expect, it } from "vitest";
import {
  composeAnswer,
  detectLanguage,
  isFirstAid,
  isStorageQuestion,
  preferLanguage,
} from "../src/index.js";
import { US_SHELF } from "./fixtures.js";

describe("detectLanguage (plain code)", () => {
  it.each([
    ["Can I use the bleach gel with the toilet descaler?", "en"],
    ["Mag ik bleek en ontkalker samen gebruiken?", "nl"],
    ["Mijn kind heeft aan de WC-reiniger gezeten, wat moet ik doen?", "nl"],
    ["Is er iets gevaarlijks in mijn kast?", "nl"],
    ["Darf ich Bleiche und Essig zusammen benutzen?", "de"],
    ["Je peux mélanger la javel et le vinaigre ?", "fr"],
    ["¿Puedo usar lejía con vinagre?", "es"],
    ["Posso usare la candeggina con l'aceto?", "it"],
    ["Можно ли смешивать отбеливатель и уксус?", "other"],
    ["漂白剤と酢を混ぜてもいいですか", "ja"],
    ["我可以把漂白剂和醋混在一起用吗？", "zh"],
    ["क्या मैं ब्लीच और सिरका साथ में इस्तेमाल कर सकता हूँ?", "hi"],
    ["¿Qué hago si la lejía le cae en la piel a mi hijo?", "es"],
    ["Que dois-je faire si mon enfant a avalé du produit ?", "fr"],
    ["Was soll ich tun, wenn mein Kind es verschluckt hat?", "de"],
    ["???", "other"],
  ])("%s → %s", (q, lang) => expect(detectLanguage(q)).toBe(lang));
});

describe("isFirstAid (the plain-code shortcut)", () => {
  it.each([
    "My kid got bleach on their hand",
    "I splashed the descaler in my eye",
    "the baby drank some of the dish soap",
    "my son touched the toilet gel",
    "I breathed the fumes and feel dizzy",
    "Mijn kind heeft aan de WC-reiniger gezeten",
    "it got in my mouth",
  ])("first aid: %s", (q) => expect(isFirstAid(q)).toBe(true));

  it.each([
    "I have little kids at home. What should I worry about?",
    "Can I use the bleach and the toilet bowl cleaner together?",
    "Which of these shouldn't be stored together?",
    "What can I clean the kitchen with?",
  ])("not first aid: %s", (q) => expect(isFirstAid(q)).toBe(false));
});

describe("preferLanguage: one copy of each multilingual label line", () => {
  const c = (language: string, original: string, english = "Do not mix with bleach.") => ({
    productId: "nl-descaler",
    productName: "toilet descaler",
    field: "mixingWarnings" as const,
    original,
    language,
    english,
  });
  const shelf = [{ id: "nl-descaler", language: "nl" }] as unknown as Parameters<
    typeof preferLanguage
  >[2];
  const list = [
    c("fr", "Ne pas mélanger avec l'eau de javel."),
    c("nl", "Niet mengen met bleekmiddel."),
    c("fr", "Autre.", "Other line."),
  ];

  it("translations that differ slightly are still one line", () => {
    const fr = c(
      "fr",
      "Ne pas utiliser en combinaison.",
      "Warning! Do not use in combination with other products. May release dangerous gases (chlorine).",
    );
    const nl = c(
      "nl",
      "Niet in combinatie gebruiken.",
      "Warning! Do not use in combination with other products. Dangerous gases (chlorine) may be released.",
    );
    expect(preferLanguage([fr, nl], "nl", shelf).map((x) => x.language)).toEqual(["nl"]);
    const de = c(
      "de",
      "Nicht zusammen verwenden.",
      "Warning! Do not use together with other products, as dangerous gases (chlorine) may be released.",
    );
    expect(preferLanguage([fr, de], "en", shelf)).toHaveLength(1);
  });

  it("different warnings never merge", () => {
    const a = c("fr", "Ne pas mélanger avec des acides.", "Do not mix with acids.");
    const b = c("nl", "Niet mengen met ammoniak.", "Do not mix with ammonia.");
    const d = c("nl", "Niet mengen met azijn.", "Do not mix with vinegar.");
    expect(preferLanguage([a, b, d], "nl", shelf)).toHaveLength(3);
  });

  it("keeps the question's language, then the label's own language", () => {
    expect(preferLanguage(list, "nl", shelf).map((x) => x.original)).toEqual([
      "Niet mengen met bleekmiddel.",
      "Autre.",
    ]);
    expect(preferLanguage(list, "en", shelf).map((x) => x.original)).toEqual([
      "Niet mengen met bleekmiddel.",
      "Autre.",
    ]);
    expect(preferLanguage(list, "fr", shelf)[0]?.original).toBe(
      "Ne pas mélanger avec l'eau de javel.",
    );
  });
});

describe("storage wording beats the model's intent", () => {
  it.each([
    ["Which of these shouldn't be stored together?", true],
    ["Mag ik dit samen bewaren?", true],
    ["Anything on this shelf I should be careful with?", false],
    ["Can I mix these and store the rest?", false],
  ])("%s → %s", (q, yes) => expect(isStorageQuestion(q)).toBe(yes));

  it("model says mixing, words say stored → a storage answer", () => {
    const q = "Which of these shouldn't be stored together?";
    const a = composeAnswer(q, US_SHELF, {
      intent: "mixing",
      products: [],
      chemicals: [],
      exposure: "unknown",
    });
    expect(a.sections.map((s) => s.kind)).toEqual(["storage"]);
  });
});
