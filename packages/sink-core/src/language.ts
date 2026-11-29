/**
 * The question's language, by plain code (never the model): the script first (Han, kana,
 * Devanagari), then a small stop-word count for the Latin-script languages the app knows.
 */
export const LANGUAGES = [
  "en",
  "nl",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "zh",
  "ja",
  "hi",
  "other",
] as const;
export type Language = (typeof LANGUAGES)[number];

const STOP: Readonly<Record<Exclude<Language, "other" | "zh" | "ja" | "hi">, readonly string[]>> = {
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
    "den",
    "dem",
    "auf",
    "wenn",
    "tun",
    "soll",
    "sollte",
    "diese",
    "welche",
    "man",
    "es",
    "in",
    "etwas",
    "hat",
    "benutzen",
    "verwenden",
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
    "du",
    "je",
    "dois",
    "faire",
    "quoi",
    "si",
    "il",
    "elle",
    "dans",
    "sur",
    "ces",
    "lesquels",
    "quelque",
    "chose",
    "faut",
    "utiliser",
    "mélanger",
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
    "niña",
    "hijo",
    "hija",
    "un",
    "una",
    "usar",
    "qué",
    "hago",
    "si",
    "del",
    "las",
    "estos",
    "estas",
    "cuáles",
    "cuál",
    "se",
    "le",
    "lo",
    "pasa",
    "debo",
    "hay",
    "algo",
    "tengo",
    "cuidado",
    "mezclar",
    "guardar",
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

export interface LanguageGuess {
  language: Language;
  /** Stop words matched for it (non-Latin scripts: 9, a script is decisive). */
  score: number;
  /** How far ahead of the runner-up it is (0 = a tie: not decided). */
  margin: number;
}

/** The language plus how sure plain code is ("short or ambiguous" = score < 2 or margin 0). */
export function guessLanguage(text: string): LanguageGuess {
  text = nfc(text);
  const none: LanguageGuess = { language: "other", score: 0, margin: 0 };
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (!letters) return none;
  const count = (re: RegExp) => letters.replace(re, "").length;
  const kana = letters.length - count(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  const han = letters.length - count(/\p{Script=Han}/gu);
  const deva = letters.length - count(/\p{Script=Devanagari}/gu);
  const latin = letters.length - count(/\p{Script=Latin}/gu);
  if (deva / letters.length >= 0.5) return { language: "hi", score: 9, margin: 9 };
  if ((kana + han) / letters.length >= 0.5)
    return { language: kana > 0 ? "ja" : "zh", score: 9, margin: 9 };
  // Other non-Latin scripts (Cyrillic, Greek, Arabic, Hebrew…): not one we know.
  if (latin / letters.length < 0.5) return none;
  const words = text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  const scores = (Object.entries(STOP) as [Language, readonly string[]][])
    .map(([lang, list]) => ({ lang, score: words.filter((w) => list.includes(w)).length }))
    .sort((x, y) => y.score - x.score);
  const [first, second] = scores;
  if (!first || first.score === 0) return none;
  return { language: first.lang, score: first.score, margin: first.score - (second?.score ?? 0) };
}

export function detectLanguage(text: string): Language {
  text = nfc(text);
  return guessLanguage(text).language;
}
import { nfc } from "./text.js";
