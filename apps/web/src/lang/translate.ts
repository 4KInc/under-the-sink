/**
 * Printed label lines in the answer language, translated on the device only (Chrome's Translator
 * API; never a cloud call). Only words are translated: numbers, units, phone numbers, H/P codes and
 * chemical names are swapped for placeholders first and put back after (Panel's lesson: "40'"
 * came back as "40 feet"). If any placeholder is lost or the translation brings its own digits, the
 * translation is thrown away and the label's own English is shown instead.
 */

/** Numbers with units, phone numbers, H/P/EUH codes, chemical names. */
const PROTECT = new RegExp(
  [
    // Phone numbers and numbers with units ("1-800-222-1222", "5 %", "15 min", "40°C", "1,5 l")
    String.raw`\+?\d[\d\s().,/-]*\d(?:\s?(?:%|ml|mL|cl|l|L|g|kg|mg|cm|mm|°C|°F|min|minutes?|minuten|minutos|Minuten|uur|horas?|hours?|h|fl\.?\s?oz|oz)(?![\p{L}]))?`,
    String.raw`\d(?:\s?(?:%|ml|l|g|°C|min|h)(?![\p{L}]))?`,
    String.raw`(?<![\p{L}])(?:EUH|H|P)\d{3}(?:\s?\+\s?(?:H|P)\d{3})*`,
    // Chemical names (common printed actives, several languages)
    String.raw`(?<![\p{L}])(?:sodium|natrium|potassium|kalium|calcium)?\s?(?:hypochlori\p{L}*|hydroxi\p{L}*|hydroxyde|hidr[óo]xido|carbonat\p{L}*|percarbonat\p{L}*)`,
    String.raw`(?<![\p{L}])(?:hypochlorite de sodium|hipoclorito de sodio|natriumhypochloriet|natriumhypochlorit)`,
    String.raw`(?<![\p{L}])(?:hydrochloric|citric|lactic|sulfamic|sulphamic|phosphoric|formic|acetic|glycolic|oxalic)\s+acid`,
    String.raw`(?<![\p{L}])\p{L}*(?:zuur|säure)(?![\p{L}])`,
    String.raw`(?<![\p{L}])(?:ammonia\p{L}*|ammonium\s?\p{L}*|amon[ií]aco|ammoniak|hydrogen peroxide|waterstofperoxide|wasserstoffperoxid|ethanol|isopropanol|chlor\p{L}*)`,
  ].join("|"),
  "giu",
);

const MARK = (i: number) => `⟦${i}⟧`;

export function protect(text: string): { masked: string; kept: string[] } {
  const kept: string[] = [];
  const masked = text.replace(PROTECT, (m) => {
    const lead = m.match(/^\s*/)?.[0] ?? "";
    kept.push(m.slice(lead.length));
    return `${lead}${MARK(kept.length - 1)}`;
  });
  return { masked, kept };
}

/** Put the kept pieces back; null if the translator lost, doubled or invented any of them. */
export function restore(translated: string, kept: readonly string[]): string | null {
  let out = translated;
  for (let i = 0; i < kept.length; i++) {
    const n = out.split(MARK(i)).length - 1;
    if (n !== 1) return null;
  }
  // Digits outside the placeholders would be the translator's own (a converted unit, a number).
  if (/\d/.test(out.replace(/⟦\d+⟧/g, ""))) return null;
  for (let i = 0; i < kept.length; i++) out = out.replace(MARK(i), kept[i] as string);
  // A placeholder the original never had.
  return /⟦\d+⟧/.test(out) ? null : out;
}

export type Translate = (text: string, from: string, to: string) => Promise<string>;

/** Translate words only; null when the translation can't be trusted to keep the numbers. */
export async function translateLine(
  text: string,
  from: string,
  to: string,
  translate: Translate,
): Promise<string | null> {
  const { masked, kept } = protect(text);
  try {
    const out = (await translate(masked, from, to)).trim();
    if (!out) return null;
    return restore(out, kept);
  } catch {
    return null;
  }
}

interface TranslatorApi {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(o: { sourceLanguage: string; targetLanguage: string }): Promise<{
    translate(text: string): Promise<string>;
  }>;
}

/**
 * Chrome's on-device Translator, or null when the browser has none. `prepare` creates translators
 * from a click (a language pack may need downloading, which needs the click); `translate` uses
 * only translators that are ready, and never waits for a download.
 */
export function onDeviceTranslator(): {
  prepare(pairs: readonly (readonly [string, string])[]): void;
  translate: Translate;
} | null {
  const api = (globalThis as { Translator?: TranslatorApi }).Translator;
  if (!api?.create) return null;
  const made = new Map<string, Promise<{ translate(t: string): Promise<string> } | null>>();
  const key = (f: string, t: string) => `${f}>${t}`;
  const make = (f: string, t: string) => {
    const k = key(f, t);
    if (!made.has(k)) {
      const p = api.create({ sourceLanguage: f, targetLanguage: t }).catch(() => null);
      made.set(k, p);
      void p.then((x) => {
        if (!x) made.delete(k);
      });
    }
    return made.get(k);
  };
  return {
    prepare(pairs) {
      for (const [f, t] of pairs) if (f !== t) void make(f, t);
    },
    async translate(text, from, to) {
      let t = made.get(key(from, to));
      if (!t) {
        const s = await api.availability({ sourceLanguage: from, targetLanguage: to });
        if (s !== "available") throw new Error(`translator ${s}`);
        t = make(from, to);
      }
      const tr = await t;
      if (!tr) throw new Error("no translator");
      return tr.translate(text);
    },
  };
}
