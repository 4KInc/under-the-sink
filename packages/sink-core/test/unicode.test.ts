/**
 * Word edges that know accented letters. JS `\b` only knows ASCII word characters, so "\b[áa]cidos"
 * never matched "ácidos" after a space: a Spanish label's "No mezclar con ácidos" didn't name acids.
 * Every pattern now uses (?<![\p{L}\p{N}]) … (?![\p{L}\p{N}]) with the `u` flag, and text is
 * NFC-normalized before matching (decomposed "a" + U+0301 is the same "á").
 */
import { describe, expect, it } from "vitest";
import {
  checkMix,
  classifyQuestion,
  composeAnswer,
  isFirstAid,
  namedKinds,
  routesIn,
  sizeToMl,
} from "../src/index.js";
import { descaler, product } from "./fixtures.js";

const NFD = (s: string) => s.normalize("NFD");
const es = (t: string, english: string) => ({ original: t, language: "es", english });

describe("printed warnings naming acids, in every reviewed language", () => {
  const acid = [
    "no mezclar con ácidos",
    "No mezclar con ácidos.",
    "NO MEZCLAR CON ÁCIDOS",
    "No usar junto con ácido",
    "ne pas mélanger avec des acides",
    "Ne pas mélanger avec des ACIDES",
    "nicht mit Säuren mischen",
    "NICHT MIT SÄUREN MISCHEN",
    "niet mengen met zuren",
    "Niet mengen met zure producten",
  ];
  for (const t of acid) {
    it(`"${t}" names acid (also decomposed)`, () => {
      expect(namedKinds(t).has("acid")).toBe(true);
      expect(namedKinds(NFD(t)).has("acid")).toBe(true);
    });
  }

  it("look-alikes are still not acid", () => {
    for (const t of [
      "zuurstof",
      "actieve zuurstof",
      "zuurstofbleekmiddel",
      "Sauerstoff",
      "acidulado",
    ])
      expect(namedKinds(t).has("acid"), t).toBe(false);
  });

  it("accented stems keep matching to the end of the word", () => {
    expect(namedKinds("no mezclar con lejía").has("hypochlorite")).toBe(true);
    expect(namedKinds("ne pas utiliser avec un détartrant").has("acid")).toBe(true);
    expect(namedKinds("avec un détartrant à base d'acide").has("acid")).toBe(true);
    expect(namedKinds("no mezclar con amoníaco").has("ammonia")).toBe(true);
    expect(namedKinds("NO MEZCLAR CON AMONÍACO").has("ammonia")).toBe(true);
    expect(namedKinds("no usar con peróxido").has("hydrogen_peroxide")).toBe(true);
  });

  it("a Spanish warning naming acids makes the pair 'Don't use these together'", () => {
    const degreaser = product({
      id: "x-es-degreaser",
      name: "desengrasante",
      classes: ["enzyme_or_surfactant"],
      language: "es",
      region: "EU",
      mix: [es("No mezclar con ácidos.", "Do not mix with acids.")],
    });
    const r = checkMix([degreaser, descaler]);
    expect(r.verdict).toBe("dont_use_together");
    expect(r.citations.some((c) => c.original === "No mezclar con ácidos.")).toBe(true);
  });
});

describe("first aid with accents, from plain code", () => {
  const cases: [string, string][] = [
    ["A mi hijo le cayó lejía en los ojos", "eyes"],
    ["Mi hija tragó lejía", "swallowed"],
    ["MI HIJA TRAGÓ LEJÍA", "swallowed"],
    ["Il a ingéré de l'eau de javel", "swallowed"],
    ["Mon fils a reçu du détartrant dans les yeux", "eyes"],
    ["Mein Kind hat Reiniger verschluckt", "swallowed"],
    ["Mijn kind heeft wc-gel ingeslikt", "swallowed"],
    ["Er is bleek in zijn ogen gekomen", "eyes"],
  ];
  for (const [q, route] of cases) {
    it(`"${q}" → first aid (${route}), also decomposed`, () => {
      for (const t of [q, NFD(q)]) {
        expect(isFirstAid(t)).toBe(true);
        expect(routesIn(t)).toContain(route);
      }
    });
  }

  it('"jabón de manos" (hand soap) is a product, not an exposure', () => {
    for (const q of [
      "¿Dónde guardo el jabón de manos?",
      "¿Puedo usar el jabón de manos con la lejía?",
      "¿El jabón para manos es peligroso?",
    ]) {
      expect(isFirstAid(q), q).toBe(false);
      expect(classifyQuestion(q), q).not.toContain("exposure");
    }
  });
});

describe("units and question words at accented edges", () => {
  it("a unit is a whole word", () => {
    expect(sizeToMl("750 ml")).toBe(750);
    expect(sizeToMl("1 légère")).toBeNull();
  });

  it("a Spanish mixing question naming ácido is a 'don't' pair", () => {
    const bleach = product({ id: "x-lejia", name: "lejía", classes: ["hypochlorite"] });
    const a = composeAnswer("¿Puedo mezclar la lejía con ácido?", [bleach], null);
    const mix = a.sections[0];
    expect(mix?.kind).toBe("mix");
    expect(mix && "verdict" in mix ? mix.verdict : null).toBe("dont_use_together");
  });
});

describe("two hand soaps: the one asked about is never dropped", () => {
  // The Pixel gate shelf: the Dutch sample's hand soap (names written out) plus an orange one from
  // a cloud read, whose contents are unknown. "the orange hand soap" in Spanish or Dutch must keep
  // the unknown one, so the answer says "I can't confirm what's in …", not only the known soap's.
  const bleachGel = product({
    id: "x-bleach-gel",
    name: "bleach toilet cleaner gel",
    classes: ["hypochlorite"],
    language: "nl",
    region: "EU",
  });
  const refill = {
    ...product({
      id: "x-soap-refill",
      name: "hand soap",
      classes: ["enzyme_or_surfactant"],
      language: "nl",
      region: "EU",
    }),
    names: { es: "jabón de manos", nl: "handzeep" },
  };
  const orange = product({
    id: "x-soap-orange",
    name: "liquid hand soap",
    classes: ["unknown"],
    language: "nl",
    region: "EU",
  });
  for (const q of [
    "puedo usar el jabón de manos naranja con el gel con lejía",
    "mag ik de oranje handzeep samen met de bleekgel gebruiken",
  ]) {
    it(q, () => {
      const a = composeAnswer(q, [bleachGel, refill, orange], null);
      const mix = a.sections[0];
      expect(mix?.kind).toBe("mix");
      expect(mix && "verdict" in mix ? mix.verdict : null).toBe("cant_confirm");
    });
  }
});
