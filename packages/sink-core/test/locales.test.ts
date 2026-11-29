import { describe, expect, it } from "vitest";
import {
  ANSWER_LANGS,
  composeAnswer,
  containsSafetyClaim,
  DANGEROUS_PAIRS,
  ENGLISH_SAFETY,
  fill,
  isFirstAid,
  KIND_WORDS,
  LOCALES,
  localizeAnswer,
  NEVER_SAFE_BY_LANG,
  routesIn,
  safetyStrings,
  shownText,
  WORDS,
  type AnswerLang,
  type LabelRecord,
} from "../src/index.js";
import {
  ALL,
  bleach,
  bleachGel,
  descaler,
  drainAcid,
  drainLye,
  glass,
  lacticSpray,
  NL_SHELF,
  peroxide,
  rubbingAlcohol,
  toiletQuat,
  US_SHELF,
} from "./fixtures.js";

const REVIEWED = ANSWER_LANGS.filter((l) => LOCALES[l].reviewed);
const strings = (o: unknown): string[] =>
  typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : [];
const holes = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("locales: hand-written, complete, never safe", () => {
  it("ships Spanish, Dutch, French and German as reviewed; others fall back to English safety text", () => {
    expect(REVIEWED).toEqual(["en", "es", "nl", "fr", "de"]);
    for (const l of ["zh", "ja", "hi"] as const) expect(safetyStrings(l)).toBe(ENGLISH_SAFETY);
  });

  it("English locale is exactly the core's own words", () => {
    for (const [k, v] of Object.entries(WORDS))
      if (typeof v === "string")
        expect(ENGLISH_SAFETY[k as keyof typeof ENGLISH_SAFETY], k).toBe(v);
    for (const r of DANGEROUS_PAIRS)
      expect(ENGLISH_SAFETY.rules[r.id as keyof typeof ENGLISH_SAFETY.rules]).toBe(r.reason);
    expect(ENGLISH_SAFETY.kinds).toEqual(KIND_WORDS);
  });

  it.each(REVIEWED)("%s: every safety string is filled, with the same placeholders", (lang) => {
    const L = safetyStrings(lang);
    const pairs = (o: object, e: object, path = ""): [string, string, string][] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === "string"
          ? [[path + k, v, (e as Record<string, string>)[k] as string]]
          : pairs(v as object, (e as Record<string, object>)[k] as object, `${path + k}.`),
      );
    for (const [k, v, en] of pairs(L, ENGLISH_SAFETY)) {
      expect(v.trim(), k).not.toBe("");
      expect(holes(v), k).toEqual(holes(en));
      if (lang !== "en" && !/^(alcohol|pesticides|Danger|Irritant)$/.test(v))
        expect(v, k).not.toBe(en);
    }
  });

  it.each(ANSWER_LANGS)(
    "%s: no string claims anything is safe (per-language banned list)",
    (lang) => {
      const all = [...strings(safetyStrings(lang)), ...strings(LOCALES[lang].ui)];
      expect(all.filter(containsSafetyClaim)).toEqual([]);
      // The banned list itself catches the phrases it should.
      const samples: Partial<Record<AnswerLang, string[]>> = {
        es: ["Es seguro mezclarlos", "No pasa nada", "sin peligro"],
        nl: ["Dat is veilig", "geen probleem", "kan geen kwaad"],
        fr: ["C'est sûr", "sans danger", "pas de problème"],
        de: ["Das ist sicher", "kein Problem", "unbedenklich"],
        zh: ["这是安全的", "没问题"],
        ja: ["安全です", "大丈夫です"],
        hi: ["यह सुरक्षित है"],
      };
      for (const s of samples[lang] ?? []) expect(containsSafetyClaim(s), s).toBe(true);
      if (lang !== "en") expect(NEVER_SAFE_BY_LANG[lang]?.length).toBeGreaterThan(0);
    },
  );
});

/** The 9 pairs that must always get "Don't use these together". */
const MUST_DONT: [LabelRecord, LabelRecord][] = [
  [bleach, descaler],
  [bleach, glass],
  [bleach, rubbingAlcohol],
  [bleach, peroxide],
  [peroxide, descaler],
  [drainLye, drainAcid],
  [bleach, toiletQuat],
  [bleachGel, descaler],
  [bleachGel, lacticSpray],
];

describe("the 9 must-don't pairs, asked in every language", () => {
  for (const lang of ANSWER_LANGS)
    it.each(MUST_DONT.map(([a, b]) => [a.name, b.name, a, b] as const))(
      `${lang}: %s + %s`,
      (_x, _y, a, b) => {
        const q = fill(LOCALES[lang].ui.pairQuestion, { a: a.name, b: b.name });
        const raw = composeAnswer(q, ALL, null);
        const { answer, untranslated } = localizeAnswer(raw, lang);
        const mix = answer.sections.find((s) => s.kind === "mix");
        expect(mix?.kind === "mix" && mix.verdict, q).toBe("dont_use_together");
        expect(mix?.headline).toBe(safetyStrings(lang).dontUseTogether);
        expect(shownText(answer).filter(containsSafetyClaim)).toEqual([]);
        expect(untranslated).toEqual([]);
      },
    );
});

describe("localized answers: no English left in reviewed languages, never safe", () => {
  const questions = (lang: AnswerLang, shelf: readonly LabelRecord[]) => {
    const ui = LOCALES[lang].ui;
    const out = [ui.careQuestion, ui.storeQuestion];
    for (const a of shelf) out.push(fill(ui.skinQuestion, { a: a.name }));
    for (let i = 0; i < shelf.length; i++)
      for (let j = i + 1; j < shelf.length; j++)
        out.push(
          fill(ui.pairQuestion, {
            a: (shelf[i] as LabelRecord).name,
            b: (shelf[j] as LabelRecord).name,
          }),
        );
    return out;
  };
  for (const lang of ANSWER_LANGS)
    it(`${lang}: every pair, first aid, care and storage question on both shelves`, () => {
      for (const shelf of [US_SHELF, NL_SHELF, ALL])
        for (const q of questions(lang, shelf)) {
          const { answer, untranslated } = localizeAnswer(composeAnswer(q, shelf, null), lang);
          expect(untranslated, q).toEqual([]);
          expect(shownText(answer).filter(containsSafetyClaim), q).toEqual([]);
          expect(answer.lang).toBe(lang);
          // Printed label lines are never rewritten.
          for (const s of answer.sections)
            if ("citations" in s)
              for (const c of s.citations)
                if (c.field !== "rule") expect(c.original.length).toBeGreaterThan(0);
        }
    });

  it("uses the record's own name in the answer language when it has one", () => {
    const named = { ...bleach, names: { es: "lejía con cloro" } };
    const q = "¿Puedo usar la lejía con cloro y el limpiador de inodoros juntos?";
    const raw = composeAnswer(q, [named, toiletQuat], null);
    const { answer } = localizeAnswer(raw, "es", new Map([[bleach.name, "lejía con cloro"]]));
    expect(raw.productIds).toEqual(expect.arrayContaining(["us-bleach", "us-toilet"]));
    expect(shownText(answer).join(" ")).toContain("No los use juntos");
    const care = localizeAnswer(
      composeAnswer(
        "¿Hay algo en este estante con lo que deba tener cuidado?",
        [named, toiletQuat],
        null,
      ),
      "es",
      new Map([[bleach.name, "lejía con cloro"]]),
    ).answer.sections.find((s) => s.kind === "care");
    expect(care?.kind === "care" && care.dangerousPairs[0]?.names).toContain("lejía con cloro");
  });
});

describe("product words are not body words", () => {
  it.each(["puedo usar el jabón de manos con la lejía", "mag ik de handzeep met bleek gebruiken"])(
    "%s is not first aid",
    (q) => expect(isFirstAid(q)).toBe(false),
  );
});

describe("first aid in Spanish and Dutch: the plain-code shortcut, no model", () => {
  const cases: [string, "eyes" | "skin" | "swallowed" | "inhaled"][] = [
    ["Mi hijo se echó lejía en los ojos", "eyes"],
    ["¿Qué hago si la lejía le cae en la piel?", "skin"],
    ["Mi hija se tragó un poco de lejía", "swallowed"],
    ["Inhalé los vapores de la lejía y estoy mareado", "inhaled"],
    ["Mijn kind heeft bleek in de ogen gekregen", "eyes"],
    ["Er zit wc-reiniger op de huid van mijn zoon", "skin"],
    ["Mijn dochter heeft afwasmiddel ingeslikt", "swallowed"],
    ["Ik heb de dampen van de ontkalker ingeademd", "inhaled"],
  ];
  it.each(cases)("%s → %s", (q, route) => {
    expect(isFirstAid(q)).toBe(true);
    expect(routesIn(q)).toContain(route);
    const a = composeAnswer(q, [...US_SHELF, ...NL_SHELF], null);
    expect(a.sections[0]?.kind).toBe("exposure");
    const lang = /^(mi|¿|inhal)/i.test(q) ? "es" : "nl";
    const { answer, untranslated } = localizeAnswer(a, lang);
    expect(untranslated).toEqual([]);
    const ex = answer.sections[0];
    expect(ex?.kind === "exposure" && ex.emergency[0]).toBe(safetyStrings(lang).emergency);
  });
});
