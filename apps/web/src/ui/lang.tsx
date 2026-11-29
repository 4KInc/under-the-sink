/** The answer's language for the card and its quotes: words, the on-device translator, names. */
import {
  LOCALES,
  safetyStrings,
  type AnswerLang,
  type SafetyStrings,
  type UiStrings,
} from "@sink/core";
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { Translate } from "../lang/translate";

export interface LangInfo {
  lang: AnswerLang;
  /** On-device translation of printed label lines (null: none on this browser). */
  translate: Translate | null;
  /** A product's name in the answer language, by id. */
  nameOf?: (id: string) => string | undefined;
}

export const LangContext = createContext<LangInfo>({ lang: "en", translate: null });

export function useWords(): {
  lang: AnswerLang;
  ui: UiStrings;
  safety: SafetyStrings;
  translate: Translate | null;
  nameOf: (id: string) => string | undefined;
} {
  const { lang, translate, nameOf } = useContext(LangContext);
  return {
    lang,
    ui: LOCALES[lang].ui,
    safety: safetyStrings(lang),
    translate,
    nameOf: nameOf ?? (() => undefined),
  };
}
