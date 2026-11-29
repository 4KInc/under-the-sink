/**
 * An answer in the person's language. The safety core builds every answer in English; this maps
 * each of its fixed sentences to the hand-written sentence for that language (locales.ts). Pure
 * lookup and fill-in: no model, no machine translation. Printed label lines (citations) are never
 * touched: they stay exactly as printed. A sentence with no entry stays in English and is listed
 * in `untranslated` (tests require none for reviewed languages).
 */
import type { AskAnswer, AskSection } from "./ask.js";
import type { LabelRecord } from "./record.js";
import type { Kind } from "./rules.js";
import type { Citation } from "./safety.js";
import {
  ENGLISH_SAFETY as E,
  fill,
  safetyStrings,
  type AnswerLang,
  type SafetyStrings,
} from "./locales.js";

/** A product's name in the answer language: the record's own if it has one, else the original. */
export function nameIn(r: Pick<LabelRecord, "name" | "names">, lang: AnswerLang): string {
  return r.names?.[lang]?.trim() || r.name;
}

type Plain = {
  [K in keyof SafetyStrings]: SafetyStrings[K] extends string ? K : never;
}[keyof SafetyStrings];
const TEMPLATES = new Set<Plain>([
  "cantConfirm",
  "labelSaysDontMix",
  "labelSaysNotWith",
  "contains",
]);
const PLAIN = (Object.keys(E) as (keyof SafetyStrings)[]).filter(
  (k): k is Plain => typeof E[k] === "string" && !TEMPLATES.has(k as Plain),
);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "I can't confirm what's in {name}." → /^I can't confirm what's in (.+)\.$/ */
const pattern = (t: string) => new RegExp(`^${esc(t).replace(/\\\{\w+\\\}/g, "(.+)")}$`);
const RE = {
  cantConfirm: pattern(E.cantConfirm),
  labelSaysDontMix: pattern(E.labelSaysDontMix),
  labelSaysNotWith: pattern(E.labelSaysNotWith),
  contains: pattern(E.contains),
};
const KIND_BY_WORD = new Map((Object.entries(E.kinds) as [Kind, string][]).map(([k, w]) => [w, k]));

export interface Localized {
  answer: AskAnswer;
  /** English sentences that had no entry for this language (none expected when reviewed). */
  untranslated: string[];
}

/**
 * `names` maps a product's original name to its name in the answer language (nameIn). Unreviewed
 * languages keep the English safety text (by design, not counted as untranslated).
 */
export function localizeAnswer(
  a: AskAnswer,
  lang: AnswerLang,
  names: ReadonlyMap<string, string> = new Map(),
): Localized {
  const L = safetyStrings(lang);
  const untranslated: string[] = [];
  const name = (n: string) => names.get(n) ?? n;
  const exact = new Map<string, string>();
  for (const k of PLAIN) exact.set(E[k], L[k]);
  for (const [id, text] of Object.entries(E.rules))
    exact.set(text, L.rules[id as keyof SafetyStrings["rules"]]);

  /** One sentence; null if it isn't one of the core's. */
  const sentence = (s: string): string | null => {
    const hit = exact.get(s);
    if (hit !== undefined) return hit;
    let m = RE.cantConfirm.exec(s);
    if (m) return fill(L.cantConfirm, { name: name(m[1] as string) });
    m = RE.labelSaysDontMix.exec(s);
    if (m) return fill(L.labelSaysDontMix, { name: name(m[1] as string) });
    m = RE.labelSaysNotWith.exec(s);
    if (m) {
      const what = m[2] as string;
      const kind = KIND_BY_WORD.get(what);
      return fill(L.labelSaysNotWith, {
        product: name(m[1] as string),
        what: kind ? L.kinds[kind] : name(what),
      });
    }
    m = RE.contains.exec(s);
    if (m) {
      const list = (m[1] as string).split(", ").map((w) => {
        const k = KIND_BY_WORD.get(w);
        return k ? L.kinds[k] : w;
      });
      return fill(L.contains, { list: list.join(", ") });
    }
    // Several products: "A + B: reason".
    m = /^(.+?) \+ (.+?): (.+)$/.exec(s);
    if (m) {
      const rest = sentence(m[3] as string);
      return rest === null ? null : `${name(m[1] as string)} + ${name(m[2] as string)}: ${rest}`;
    }
    return null;
  };
  const tr = (s: string): string => {
    if (lang === "en") return s;
    const out = sentence(s);
    if (out === null) {
      untranslated.push(s);
      return s;
    }
    return out;
  };
  /** Info summaries: "<printed signal word> · contains …" (the printed word stays as printed). */
  const summary = (s: string) =>
    s
      .split(" · ")
      .map((part) => (lang === "en" ? part : (sentence(part) ?? part)))
      .join(" · ");
  const ruleLine = (c: Citation): Citation => {
    if (c.field !== "rule" || lang === "en") return c;
    return { ...c, original: tr(c.original), language: lang };
  };
  const cites = (l: readonly Citation[]) => l.map(ruleLine);

  const section = (s: AskSection): AskSection => {
    switch (s.kind) {
      case "exposure":
        return {
          ...s,
          headline: tr(s.headline),
          notes: s.notes.map(tr),
          emergency: s.emergency.map(tr),
          citations: cites(s.citations),
        };
      case "mix":
        return {
          ...s,
          headline: tr(s.headline),
          reasons: s.reasons.map(tr),
          pairs: s.pairs.map((p) => ({ ...p, reasons: p.reasons.map(tr) })),
          citations: cites(s.citations),
        };
      case "storage":
        return {
          ...s,
          headline: tr(s.headline),
          notes: s.notes.map(tr),
          apart: s.apart.map((p) => ({ ...p, reasons: p.reasons.map(tr) })),
          citations: cites(s.citations),
        };
      case "care":
        return {
          ...s,
          headline: tr(s.headline),
          notes: s.notes.map(tr),
          dangerousPairs: s.dangerousPairs.map((p) => ({
            ...p,
            names: [name(p.names[0]), name(p.names[1])],
            reasons: p.reasons.map(tr),
            quote: ruleLine(p.quote),
          })),
          signalProducts: s.signalProducts.map((p) => ({ ...p, name: name(p.name) })),
          citations: cites(s.citations),
        };
      case "info":
        return {
          ...s,
          headline: tr(s.headline),
          notes: s.notes.map(tr),
          products: s.products.map((p) => ({
            ...p,
            name: name(p.name),
            summary: summary(p.summary),
          })),
          citations: cites(s.citations),
        };
      case "choose":
        return { ...s, headline: tr(s.headline) };
    }
  };

  const answer: AskAnswer = {
    ...a,
    lang,
    sections: a.sections.map(section),
    source: tr(a.source),
  };
  // Unreviewed languages fall back to English on purpose.
  return { answer, untranslated: safetyStrings(lang) === E && lang !== "en" ? [] : untranslated };
}
