/**
 * Which language to answer in. Plain code (sink-core's guessLanguage) first; Chrome's on-device
 * Language Detector is a second opinion. Plain code wins whenever it is sure (on a disagreement
 * too); the detector decides only when plain code isn't sure; a short or ambiguous question keeps
 * the current language.
 */
import { guessLanguage, isAnswerLang, type AnswerLang } from "@sink/core";

export interface SecondOpinion {
  /** BCP 47 ("es", "pt-BR"). */
  lang: string;
  confidence: number;
}

export interface Choice {
  lang: AnswerLang;
  /** Sure enough to switch the language chip after a spoken question. */
  sure: boolean;
  by: "plain" | "detector" | "current";
}

export const DETECTOR_MIN = 0.8;
export const DETECTOR_SURE = 0.9;

const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0] ?? "";

export function chooseLanguage(
  text: string,
  current: AnswerLang,
  second: SecondOpinion | null = null,
): Choice {
  const g = guessLanguage(text);
  const plain = isAnswerLang(g.language) ? g.language : null;
  if (plain && g.score >= 2 && g.margin >= 1) return { lang: plain, sure: true, by: "plain" };
  const det = second && second.confidence >= DETECTOR_MIN ? base(second.lang) : null;
  if (det && isAnswerLang(det))
    return { lang: det, sure: (second?.confidence ?? 0) >= DETECTOR_SURE, by: "detector" };
  return { lang: current, sure: false, by: "current" };
}

/** The browser's language if the app has it, else English. */
export function startLanguage(tags: readonly string[]): AnswerLang {
  for (const t of tags) {
    const b = base(t);
    if (isAnswerLang(b)) return b;
  }
  return "en";
}

interface DetectorApi {
  availability?(): Promise<string>;
  create(): Promise<{
    detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]>;
  }>;
}

/** Chrome's Language Detector API, on the device only; null when it isn't there or ready. */
export function onDeviceDetector(): ((text: string) => Promise<SecondOpinion | null>) | null {
  const api = (globalThis as { LanguageDetector?: DetectorApi }).LanguageDetector;
  if (!api?.create) return null;
  let made: ReturnType<DetectorApi["create"]> | null = null;
  return async (text) => {
    try {
      if (!made) {
        const s = (await api.availability?.()) ?? "available";
        if (s !== "available") return null;
        made = api.create();
      }
      const top = (await (await made).detect(text))[0];
      return top ? { lang: top.detectedLanguage, confidence: top.confidence } : null;
    } catch {
      made = null;
      return null;
    }
  };
}
