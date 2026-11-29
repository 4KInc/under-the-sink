import {
  composeAnswer,
  containsSafetyClaim,
  LOCALES,
  localizeAnswer,
  safetyStrings,
  shownText,
} from "@sink/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { chooseLanguage, startLanguage } from "../src/lang/choose";
import { pickVoice } from "../src/lang/speech";
import { protect, restore, translateLine } from "../src/lang/translate";
import { spokenParts } from "../src/ui/AnswerCard";
import { NL_SHELF, US_SHELF } from "../../../packages/sink-core/test/fixtures";
import { services } from "./appServices";

describe("answer language: plain code first, detector second, else the current language", () => {
  it.each([
    ["¿Puedo usar la lejía y el limpiador de inodoros juntos?", "es"],
    ["Mag ik bleek en ontkalker samen gebruiken?", "nl"],
    ["Que dois-je faire si mon enfant a avalé du produit ?", "fr"],
    ["Was soll ich tun, wenn mein Kind es verschluckt hat?", "de"],
    ["我可以把漂白剂和醋一起用吗？", "zh"],
  ])("%s → %s", (q, lang) => expect(chooseLanguage(q, "en").lang).toBe(lang));

  it("plain code wins over the detector when it is sure", () => {
    const c = chooseLanguage("Mag ik bleek en ontkalker samen gebruiken?", "en", {
      lang: "de",
      confidence: 0.99,
    });
    expect(c).toMatchObject({ lang: "nl", by: "plain" });
  });

  it("the detector decides when plain code isn't sure", () => {
    expect(chooseLanguage("lejía + vinagre", "en", { lang: "es", confidence: 0.95 })).toMatchObject(
      {
        lang: "es",
        sure: true,
        by: "detector",
      },
    );
  });

  it("short or ambiguous questions keep the current language", () => {
    expect(chooseLanguage("bleach?", "es").lang).toBe("es");
    expect(chooseLanguage("lejía + vinagre", "nl", { lang: "es", confidence: 0.5 }).lang).toBe(
      "nl",
    );
    expect(chooseLanguage("Wc", "de").sure).toBe(false);
  });

  it("starts in the browser's language when the app has it", () => {
    expect(startLanguage(["es-MX", "en"])).toBe("es");
    expect(startLanguage(["pt-BR"])).toBe("en");
  });
});

describe("label translation on the device: words only", () => {
  const line =
    "IN CASE OF CONTACT WITH EYES rinse for 15 minutes. Contains sodium hypochlorite 5 %. EUH206. Call 1-800-222-1222.";

  it("keeps numbers, units, phone numbers, codes and chemical names as printed", async () => {
    const { masked, kept } = protect(line);
    expect(kept).toEqual(
      expect.arrayContaining([
        "15 minutes",
        "sodium hypochlorite",
        "5 %",
        "EUH206",
        "1-800-222-1222",
      ]),
    );
    expect(masked).not.toMatch(/\d(?![^⟦]*⟧)/);
    // A translator that translates the words and leaves the placeholders alone.
    const fake = vi.fn(async (t: string) =>
      t
        .replace(
          "IN CASE OF CONTACT WITH EYES rinse for",
          "EN CASO DE CONTACTO CON LOS OJOS enjuagar durante",
        )
        .replace("Contains", "Contiene")
        .replace("Call", "Llame al"),
    );
    const out = await translateLine(line, "en", "es", fake);
    expect(out).toContain("1-800-222-1222");
    expect(out).toContain("15 minutes");
    expect(out).toContain("sodium hypochlorite 5 %");
    expect(out).toContain("EUH206");
    expect(out).toContain("Contiene");
  });

  it('throws the translation away when it changes a number (the "40\'" → "40 feet" bug)', async () => {
    const units = vi.fn(async (t: string) => t.replace(/⟦0⟧/, "quince minutos"));
    expect(await translateLine(line, "en", "es", units)).toBeNull();
    const invents = vi.fn(async (t: string) => `${t} 12 m`);
    expect(await translateLine(line, "en", "es", invents)).toBeNull();
    const doubles = vi.fn(async (t: string) => `${t} ⟦1⟧`);
    expect(await translateLine(line, "en", "es", doubles)).toBeNull();
    expect(restore("⟦0⟧ y ⟦1⟧", ["a"])).toBeNull();
  });
});

describe("read aloud", () => {
  const voices = [
    { lang: "es-US", local: false, name: "online es" },
    { lang: "es-ES", local: true, name: "local es" },
    { lang: "en-US", local: true, name: "en" },
  ];
  it("picks a voice for the language, local first", () => {
    expect(pickVoice(voices, "es-ES")?.name).toBe("local es");
    expect(pickVoice(voices, "nl")).toBeNull();
  });

  it("reads the answer in its language and each label line in its own; skips lines with no voice", () => {
    const raw = composeAnswer(
      "¿Puedo usar el gel con lejía y el descalcificador juntos?",
      NL_SHELF,
      null,
    );
    const a = localizeAnswer(raw, "es").answer;
    const { parts, skipped } = spokenParts(a, voices);
    expect(parts[0]?.lang).toBe("es");
    expect(parts[0]?.text).toContain("No los use juntos");
    // The Dutch shelf's label lines are Dutch: no Dutch voice here, so they are not read.
    expect(parts.every((p) => p.lang !== "nl")).toBe(true);
    expect(skipped).toBeGreaterThan(0);
  });
});

const noViolations = async (el: Element) => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
};

async function ask(container: Element, q: string) {
  fireEvent.input(screen.getByLabelText(/Your question|Su pregunta|Je vraag/), {
    target: { value: q },
  });
  fireEvent.submit(container.querySelector("form.ask-bar") as HTMLFormElement);
}

describe("the app answers in the question's language", () => {
  it("a Spanish question gets the whole answer in Spanish (verdict, Why, call buttons, footer)", async () => {
    const s = services({}, US_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await ask(container, "¿Puedo usar la lejía y el limpiador de inodoros juntos?");
    await screen.findByRole("heading", { name: "No los use juntos" });
    const card = container.querySelector(".answer") as HTMLElement;
    expect(card.getAttribute("lang")).toBe("es-ES");
    expect(card.textContent).toContain("Por qué: según las etiquetas");
    expect(card.textContent).toContain("Al instante · funciona sin conexión");
    expect(card.textContent).not.toContain("Don't use these together");
    expect(container.querySelector("footer.bottom")?.textContent).toBe(
      safetyStrings("es").disclaimer,
    );
    // The chip follows, and so do the suggestions and the screen.
    expect(screen.getByRole("button", { name: "Idioma de la respuesta: Español" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Pregunte sobre su estante" })).toBeTruthy();
    expect(
      [...container.querySelectorAll(".suggest .chip")].some((c) => c.textContent?.startsWith("¿")),
    ).toBe(true);
    expect(
      shownText(localizeAnswer(composeAnswer("x", US_SHELF, null), "es").answer).filter(
        containsSafetyClaim,
      ),
    ).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Leer en voz alta" }));
    const parts = vi.mocked(s.voice?.speak)?.mock.calls[0]?.[0] ?? [];
    expect(parts[0]).toMatchObject({ lang: "es" });
    await noViolations(container);
  });

  it("Dutch first aid on the Dutch shelf: plain-code shortcut, Dutch words, 112 first", async () => {
    const s = services({}, NL_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await ask(container, "Mijn kind heeft bleekgel in de ogen gekregen, wat moet ik doen?");
    await screen.findByRole("heading", { name: safetyStrings("nl").exposureHeadline });
    const calls = [...container.querySelectorAll(".call")].map((a) => a.textContent);
    expect(calls[0]).toBe("Bel 112");
    expect(container.textContent).toContain(safetyStrings("nl").emergency);
    await noViolations(container);
  });

  it("no voice for the answer language: no Read aloud, and it says so", async () => {
    const s = services({}, US_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await ask(container, "Que dois-je faire si mon enfant a avalé de l'eau de Javel ?");
    await screen.findByText("Aucune voix pour Français sur cet appareil");
    expect(screen.queryByRole("button", { name: "Lire à voix haute" })).toBeNull();
  });

  it("the language chip switches the answer language by hand", async () => {
    const { container } = render(<App services={services({}, US_SHELF)} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(screen.getByRole("button", { name: "Answer language: English" }));
    await noViolations(container);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Nederlands/ }));
    expect(screen.getByRole("heading", { name: LOCALES.nl.ui.askTitle })).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("speaking a question", () => {
  const ears = (heard: string, onDevice: boolean) => ({
    listen: vi.fn(async (_lang: string, onWords: (w: string) => void) => {
      onWords(heard);
      return { result: Promise.resolve(heard), stop: vi.fn(), onDevice };
    }),
  });

  it("re-detects from the transcript and switches the chip once, saying so", async () => {
    const e = ears("¿Qué hago si la lejía le cae en la piel a mi hijo?", true);
    const { container } = render(<App services={services({ ears: e }, US_SHELF)} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(screen.getByRole("button", { name: "Speak your question" }));
    await screen.findByText("Cambiado a Español");
    expect(e.listen).toHaveBeenCalledWith("en", expect.any(Function));
    await screen.findByRole("heading", { name: safetyStrings("es").exposureHeadline });
    expect(screen.queryByText(LOCALES.en.ui.browserSpeech)).toBeNull();
    await noViolations(container);
  });

  it("listens in the chip's language; says once when the browser's speech service is used", async () => {
    const e = ears("bleach?", false);
    render(<App services={services({ ears: e }, US_SHELF)} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(screen.getByRole("button", { name: "Answer language: English" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Español/ }));
    fireEvent.click(screen.getByRole("button", { name: "Diga su pregunta" }));
    await waitFor(() => expect(e.listen).toHaveBeenCalledWith("es", expect.any(Function)));
    // A short transcript keeps the chip's language.
    await screen.findByText(LOCALES.es.ui.browserSpeech);
    expect(screen.getByRole("button", { name: "Idioma de la respuesta: Español" })).toBeTruthy();
  });
});

describe("the shelf and Add screens in the screen language", () => {
  const LANGS = ["en", "es", "nl", "fr", "de", "zh", "ja", "hi"] as const;

  it.each(LANGS)("%s: empty shelf, Add screen and shelf counts are hand-written", async (l) => {
    const ui = LOCALES[l].ui;
    const { container, unmount } = render(
      <App services={services({ languages: [LOCALES[l].tag] })} />,
    );
    expect(document.documentElement.lang).toBe(LOCALES[l].tag);
    expect(screen.getByRole("heading", { name: ui.emptyTitle })).toBeTruthy();
    expect(screen.getByRole("button", { name: ui.trySample })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: ui.addProduct }));
    expect(screen.getByRole("heading", { name: ui.addProduct })).toBeTruthy();
    expect(screen.getByText(ui.takeBoth)).toBeTruthy();
    expect(screen.getByRole("button", { name: ui.backToShelf })).toBeTruthy();
    expect((await axe.run(container)).violations).toEqual([]);
    unmount();
  });

  it("a Spanish shelf: title, count, tabs, samples menu and tile menu", () => {
    const ui = LOCALES.es.ui;
    render(<App services={services({ languages: ["es-MX"] }, [...US_SHELF.slice(0, 2)])} />);
    expect(screen.getByRole("heading", { name: ui.shelfTitle })).toBeTruthy();
    expect(screen.getByText("2 productos, guardados en este dispositivo")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Pantallas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Estante" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ejemplos" }));
    expect(screen.getByRole("menuitem", { name: ui.sampleUs })).toBeTruthy();
    const [more] = screen.getAllByRole("button", { name: /^Más opciones para / });
    fireEvent.click(more as HTMLElement);
    expect(screen.getByRole("menuitem", { name: /^Quitar / })).toBeTruthy();
  });

  it("counts: one product, several, and selected", async () => {
    const { countLine } = await import("../src/ui/ShelfScreen");
    expect(countLine(LOCALES.en.ui, 1, 0)).toBe("1 product, saved on this device");
    expect(countLine(LOCALES.nl.ui, 3, 2)).toBe("3 producten, 2 geselecteerd");
    expect(countLine(LOCALES.ja.ui, 4, 0)).toBe("4 製品、この端末に保存");
  });

  it("offline: the Add screen says up front that reading a label needs the internet", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      render(<App services={services({ languages: ["de-DE"] })} />);
      fireEvent.click(screen.getByRole("button", { name: LOCALES.de.ui.addProduct }));
      expect(screen.getByText(LOCALES.de.ui.offlineAdd)).toBeTruthy();
      onLine.mockReturnValue(true);
      fireEvent(window, new Event("online"));
      expect(screen.queryByText(LOCALES.de.ui.offlineAdd)).toBeNull();
    } finally {
      onLine.mockRestore();
    }
  });

  it("a scan that fails offline is worded in the screen language", async () => {
    const err = Object.assign(new Error("offline"), { problem: "offline" });
    const { container } = render(
      <App
        services={services({
          languages: ["fr-FR"],
          scan: async () => {
            throw err;
          },
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: LOCALES.fr.ui.addProduct }));
    const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
    for (const input of container.querySelectorAll("input[type=file]"))
      fireEvent.change(input, { target: { files: [f] } });
    fireEvent.click(screen.getByRole("button", { name: LOCALES.fr.ui.readLabel }));
    expect((await screen.findByRole("alert")).textContent).toBe(LOCALES.fr.ui.scanOffline);
  });
});
