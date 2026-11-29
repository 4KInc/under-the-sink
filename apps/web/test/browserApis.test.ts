/** The thin wrappers over Chrome's on-device APIs, against fakes of those APIs. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { onDeviceDetector } from "../src/lang/choose";
import { browserEars, browserVoice } from "../src/lang/speech";
import { onDeviceTranslator } from "../src/lang/translate";

const g = globalThis as Record<string, unknown>;
afterEach(() => {
  delete g.LanguageDetector;
  delete g.Translator;
  delete g.SpeechRecognition;
  delete g.speechSynthesis;
  delete g.SpeechSynthesisUtterance;
});

describe("Language Detector", () => {
  it("is null without the API, and asks it when it is ready", async () => {
    expect(onDeviceDetector()).toBeNull();
    g.LanguageDetector = {
      availability: async () => "available",
      create: async () => ({ detect: async () => [{ detectedLanguage: "es", confidence: 0.97 }] }),
    };
    expect(await onDeviceDetector()?.("hola")).toEqual({ lang: "es", confidence: 0.97 });
  });

  it("gives no opinion when it isn't downloaded or fails", async () => {
    g.LanguageDetector = { availability: async () => "downloadable", create: vi.fn() };
    expect(await onDeviceDetector()?.("hola")).toBeNull();
    g.LanguageDetector = {
      availability: async () => "available",
      create: async () => ({ detect: async () => Promise.reject(new Error("x")) }),
    };
    expect(await onDeviceDetector()?.("hola")).toBeNull();
  });
});

describe("Translator", () => {
  it("is null without the API; translates with a ready translator; never waits for a download", async () => {
    expect(onDeviceTranslator()).toBeNull();
    const create = vi.fn(async ({ targetLanguage }: { targetLanguage: string }) => ({
      translate: async (t: string) => `${targetLanguage}:${t}`,
    }));
    g.Translator = {
      availability: async ({ targetLanguage }: { targetLanguage: string }) =>
        targetLanguage === "es" ? "available" : "downloadable",
      create,
    };
    const t = onDeviceTranslator();
    expect(await t?.translate("hi", "en", "es")).toBe("es:hi");
    await expect(t?.translate("hi", "en", "fr")).rejects.toThrow("downloadable");
    // From a click: create (and download) it; then it is used.
    t?.prepare([
      ["en", "fr"],
      ["fr", "fr"],
    ]);
    expect(create).toHaveBeenCalledTimes(2);
    expect(await t?.translate("hi", "en", "fr")).toBe("fr:hi");
  });

  it("a translator that can't be made is tried again later", async () => {
    g.Translator = {
      availability: async () => "available",
      create: vi.fn(async () => Promise.reject(new Error("no space"))),
    };
    const t = onDeviceTranslator();
    t?.prepare([["en", "de"]]);
    await expect(t?.translate("x", "en", "de")).rejects.toThrow();
  });
});

describe("speech synthesis", () => {
  it("speaks each part with a voice for its language, skipping parts with none", () => {
    expect(browserVoice()).toBeNull();
    const spoken: { text: string; lang: string; voice: unknown }[] = [];
    const listeners: (() => void)[] = [];
    g.SpeechSynthesisUtterance = class {
      lang = "";
      voice: unknown = null;
      constructor(public text: string) {}
    };
    g.speechSynthesis = {
      getVoices: () => [
        { lang: "es-ES", localService: true, name: "Mónica" },
        { lang: "en-US", localService: true, name: "Samantha" },
      ],
      cancel: vi.fn(),
      speak: (u: { text: string; lang: string; voice: unknown }) => spoken.push(u),
      addEventListener: (_: string, cb: () => void) => listeners.push(cb),
      removeEventListener: vi.fn(),
    };
    const v = browserVoice();
    expect(v?.voices()).toEqual([
      { lang: "es-ES", local: true, name: "Mónica" },
      { lang: "en-US", local: true, name: "Samantha" },
    ]);
    const cb = vi.fn();
    const off = v?.onChange(cb);
    listeners[0]?.();
    expect(cb).toHaveBeenCalled();
    off?.();
    v?.speak([
      { text: "No los use juntos", lang: "es" },
      { text: "Niet mengen", lang: "nl" },
    ]);
    expect(spoken.map((u) => [u.text, u.lang])).toEqual([["No los use juntos", "es-ES"]]);
    v?.stop();
  });
});

describe("speech recognition", () => {
  function fakeRecognition(available: string, installs = true) {
    const made: Record<string, unknown>[] = [];
    class R {
      lang = "";
      processLocally = false;
      interimResults = false;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      static available = vi.fn(async () => available);
      static install = vi.fn(async () => {
        if (installs) available = "available";
        return installs;
      });
      constructor() {
        made.push(this as unknown as Record<string, unknown>);
      }
      start() {
        this.onresult?.({ results: [[{ transcript: "¿lejía y" }], [{ transcript: "vinagre?" }]] });
        this.onend?.();
      }
      stop() {
        this.onend?.();
      }
    }
    // Chrome has processLocally on the prototype when it can recognise on the device.
    Object.defineProperty(R.prototype, "processLocally", { value: false, writable: true });
    g.SpeechRecognition = R;
    return { R, made };
  }

  it("is null without the API", () => {
    expect(browserEars()).toBeNull();
  });

  it("recognises on the device when the language pack is there", async () => {
    const { made } = fakeRecognition("available");
    const words: string[] = [];
    const l = await browserEars()?.listen("es", (w) => words.push(w));
    expect(l?.onDevice).toBe(true);
    expect(await l?.result).toBe("¿lejía y vinagre?");
    expect(made[0]).toMatchObject({ lang: "es-ES", processLocally: true });
    expect(words).toEqual(["¿lejía y vinagre?"]);
    l?.stop();
  });

  it("installs a downloadable pack from the click", async () => {
    const { R } = fakeRecognition("downloadable");
    const l = await browserEars()?.listen("nl", () => undefined);
    expect(R.install).toHaveBeenCalled();
    expect(l?.onDevice).toBe(true);
  });

  it("falls back to the browser's own recognition when it can't run on the device", async () => {
    const { made } = fakeRecognition("unavailable");
    const l = await browserEars()?.listen("de", () => undefined);
    expect(l?.onDevice).toBe(false);
    expect(made[0]).toMatchObject({ lang: "de-DE", processLocally: false });
  });
});
