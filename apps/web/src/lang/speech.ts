/**
 * Voice in and out, in the answer language.
 *   In: Web Speech recognition with `processLocally` when the browser can recognise this language
 *   on the device (a click may install the pack); otherwise the browser's own recognition, and the
 *   app says so once ("Voice uses your browser's speech service"). The app never sends audio
 *   anywhere itself.
 *   Out: speechSynthesis with a voice for the language, local voices first. No voice for the
 *   language → no Read aloud for that answer (never the wrong accent).
 */
import { LOCALES, type AnswerLang } from "@sink/core";

export interface VoiceInfo {
  lang: string;
  local: boolean;
  name: string;
}

const base = (tag: string) => tag.toLowerCase().split(/[-_]/)[0] ?? "";

/** The voice to read `lang` with: same language, a local one first; null if there is none. */
export function pickVoice(voices: readonly VoiceInfo[], lang: string): VoiceInfo | null {
  const same = voices.filter((v) => base(v.lang) === base(lang));
  return same.find((v) => v.local) ?? same[0] ?? null;
}

export interface Segment {
  text: string;
  lang: string;
}

export interface Voice {
  voices(): VoiceInfo[];
  /** Calls back when the browser's voice list changes (it loads late in Chrome). */
  onChange(cb: () => void): () => void;
  speak(segments: readonly Segment[]): void;
  stop(): void;
}

export function browserVoice(): Voice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const all = () =>
    speechSynthesis.getVoices().map((v) => ({ lang: v.lang, local: v.localService, name: v.name }));
  return {
    voices: all,
    onChange(cb) {
      speechSynthesis.addEventListener("voiceschanged", cb);
      return () => speechSynthesis.removeEventListener("voiceschanged", cb);
    },
    speak(segments) {
      speechSynthesis.cancel();
      const real = speechSynthesis.getVoices();
      for (const s of segments) {
        const pick = pickVoice(all(), s.lang);
        if (!pick) continue;
        const u = new SpeechSynthesisUtterance(s.text);
        u.lang = pick.lang;
        u.voice = real.find((v) => v.name === pick.name && v.lang === pick.lang) ?? null;
        speechSynthesis.speak(u);
      }
    },
    stop: () => speechSynthesis.cancel(),
  };
}

// ---- Recognition

interface Recognition {
  lang: string;
  processLocally?: boolean;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface RecognitionCtor {
  new (): Recognition;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

export interface Listening {
  /** What was heard ("" if nothing). */
  result: Promise<string>;
  stop(): void;
  /** True when recognition runs on the device (processLocally). */
  onDevice: boolean;
}

export interface Ears {
  /** Start listening in `lang` (call from a click). `onWords` gets the words so far. */
  listen(lang: AnswerLang, onWords: (w: string) => void): Promise<Listening>;
}

const tag = (lang: AnswerLang) => LOCALES[lang].tag;

/** Whether this language can be recognised on the device, installing the pack if it can be. */
async function localReady(C: RecognitionCtor, lang: AnswerLang): Promise<boolean> {
  if (!C.available || !("processLocally" in C.prototype)) return false;
  const o = { langs: [tag(lang)], processLocally: true };
  try {
    const s = await C.available(o);
    if (s === "available") return true;
    if ((s === "downloadable" || s === "downloading") && C.install)
      return (await C.install(o)) && (await C.available(o)) === "available";
  } catch {
    /* not on this device */
  }
  return false;
}

export function browserEars(): Ears | null {
  const g = globalThis as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  const C = g.SpeechRecognition ?? g.webkitSpeechRecognition;
  if (!C) return null;
  return {
    async listen(lang, onWords) {
      const onDevice = await localReady(C, lang);
      const r = new C();
      r.lang = tag(lang);
      if (onDevice) r.processLocally = true;
      r.interimResults = true;
      r.continuous = false;
      const result = new Promise<string>((resolve) => {
        let heard = "";
        r.onresult = (e) => {
          heard = Array.from(e.results)
            .map((x) => x[0]?.transcript ?? "")
            .join(" ")
            .trim();
          onWords(heard);
        };
        r.onerror = () => resolve(heard);
        r.onend = () => resolve(heard);
      });
      r.start();
      return {
        result,
        onDevice,
        stop: () => {
          try {
            r.stop();
          } catch {
            /* already stopped */
          }
        },
      };
    },
  };
}
