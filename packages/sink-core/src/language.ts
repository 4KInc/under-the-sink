/**
 * The question's language, by plain code (never the model): the script first, then a small
 * stop-word count for the Latin-script languages the app knows.
 */
export const LANGUAGES = ["en", "nl", "de", "fr", "es", "it", "pt", "other"] as const;
export type Language = (typeof LANGUAGES)[number];

const STOP: Readonly<Record<Exclude<Language, "other">, readonly string[]>> = {
  en: [
    "the",
    "and",
    "can",
    "i",
    "my",
    "with",
    "is",
    "it",
    "what",
    "do",
    "of",
    "these",
    "to",
    "a",
    "on",
    "in",
    "together",
    "use",
    "should",
  ],
  nl: [
    "de",
    "het",
    "een",
    "en",
    "ik",
    "mijn",
    "mag",
    "met",
    "is",
    "wat",
    "moet",
    "samen",
    "gebruiken",
    "kan",
    "van",
    "niet",
    "kind",
    "naast",
    "welke",
    "deze",
    "aan",
    "heeft",
    "er",
    "iets",
  ],
  de: [
    "der",
    "die",
    "das",
    "und",
    "ich",
    "mein",
    "kann",
    "mit",
    "ist",
    "was",
    "zusammen",
    "nicht",
    "darf",
    "kind",
    "ein",
    "eine",
  ],
  fr: [
    "le",
    "la",
    "les",
    "et",
    "je",
    "mon",
    "ma",
    "avec",
    "est",
    "que",
    "ensemble",
    "peut",
    "puis",
    "enfant",
    "un",
    "une",
    "des",
  ],
  es: [
    "el",
    "la",
    "los",
    "y",
    "yo",
    "mi",
    "con",
    "es",
    "que",
    "juntos",
    "puedo",
    "niño",
    "un",
    "una",
    "usar",
  ],
  it: [
    "il",
    "lo",
    "la",
    "e",
    "io",
    "mio",
    "con",
    "è",
    "che",
    "insieme",
    "posso",
    "bambino",
    "un",
    "una",
    "usare",
  ],
  pt: [
    "o",
    "a",
    "os",
    "e",
    "eu",
    "meu",
    "com",
    "é",
    "que",
    "juntos",
    "posso",
    "criança",
    "um",
    "uma",
    "usar",
  ],
};

export function detectLanguage(text: string): Language {
  // Non-Latin scripts (Cyrillic, Greek, Arabic, Hebrew, CJK, Devanagari…): not one we know.
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (!letters) return "other";
  const latin = letters.replace(/[^\p{Script=Latin}]/gu, "").length;
  if (latin / letters.length < 0.5) return "other";
  const words = text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  let best: Language = "other";
  let bestScore = 0;
  for (const [lang, list] of Object.entries(STOP) as [
    Exclude<Language, "other">,
    readonly string[],
  ][]) {
    const score = words.filter((w) => list.includes(w)).length;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}
