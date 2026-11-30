import { type LabelRecord, type ScannedLabel } from "@sink/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { App } from "../src/app";
import { HazardBadge } from "../src/ui/Badges";
import { LangContext } from "../src/ui/lang";
import { STORAGE_KEY } from "../src/shelf/store";
import { NL_SHELF, US_SHELF } from "../../../packages/sink-core/test/fixtures";
import { memoryStorage, services } from "./appServices";

const noViolations = async (el: Element) => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
};

/** The call buttons, in the order shown. */
const callLinks = () =>
  screen
    .getAllByRole("link")
    .filter((a) => a.getAttribute("href")?.startsWith("tel:"))
    .map((a) => a.textContent?.trim());

describe("App", () => {
  it("empty shelf: title, add and sample buttons, no axe violations", async () => {
    const { container } = render(<App services={services()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Under the Sink");
    expect(screen.getByRole("button", { name: "Add a product" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try a sample shelf" }));
    await screen.findByRole("button", { name: "US sample shelf" });
    expect(screen.getByRole("button", { name: "Dutch sample shelf" })).toBeTruthy();
    await noViolations(container);
  });

  it("sample shelves that aren't bundled say so plainly", async () => {
    render(
      <App
        services={services({
          loadSamples: async () => {
            throw new Error("404");
          },
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try a sample shelf" }));
    fireEvent.click(await screen.findByRole("button", { name: "Dutch sample shelf" }));
    await screen.findByText("The sample shelves aren't included in this copy of the app.");
  });

  it("two sample shelves; switching between them", async () => {
    const raw = [
      {
        id: "us",
        name: "US sample shelf",
        items: [
          {
            id: "s1",
            raw: { name: "bleach", hazardClasses: ["hypochlorite"] },
            front: "s1-front.jpg",
            backs: [],
          },
        ],
      },
      {
        id: "nl",
        name: "Dutch sample shelf",
        items: [
          {
            id: "s2",
            raw: { name: "ontkalker", hazardClasses: ["acid"] },
            front: null,
            backs: [],
          },
        ],
      },
    ];
    // A first visit opens on the US sample shelf by itself.
    const { container } = render(<App services={services({ loadSamples: async () => raw })} />);
    await screen.findByText("Your cleaning shelf");
    expect(container.querySelector(".tile-photo img")?.getAttribute("src")).toBe(
      "/samples/s1-front.jpg",
    );
    // Switching lives in the header's "Samples" menu.
    fireEvent.click(screen.getByRole("button", { name: "Samples" }));
    await noViolations(container);
    fireEvent.click(screen.getByRole("menuitem", { name: "Dutch sample shelf" }));
    await screen.findByRole("button", { name: "More for ontkalker" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("first visit: a sample shelf loads by itself, Dutch for a Dutch browser; never again after", async () => {
    const raw = [
      {
        id: "us",
        name: "US sample shelf",
        items: [
          {
            id: "s1",
            raw: { name: "bleach", hazardClasses: ["hypochlorite"] },
            front: null,
            backs: [],
          },
        ],
      },
      {
        id: "nl",
        name: "Dutch sample shelf",
        items: [
          { id: "s2", raw: { name: "ontkalker", hazardClasses: ["acid"] }, front: null, backs: [] },
        ],
      },
    ];
    const nl = render(
      <App services={services({ loadSamples: async () => raw, languages: ["nl-NL"] })} />,
    );
    await screen.findByRole("button", { name: "Meer voor ontkalker" });
    nl.unmount();
    // A device that has saved a shelf before (even an empty one) keeps it as it is.
    const st = memoryStorage();
    st.setItem(STORAGE_KEY, JSON.stringify({ v: 2, items: [] }));
    render(<App services={services({ loadSamples: async () => raw, storage: st })} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByRole("button", { name: "Try a sample shelf" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "More for bleach" })).toBeNull();
  });

  it("shelf tiles: one hazard badge each, tap to select, remove from the ⋯ menu", async () => {
    const s = services({}, US_SHELF.slice(0, 3));
    const { container } = render(<App services={s} />);
    expect(screen.getByText(/^3 products/)).toBeTruthy();
    expect(container.querySelectorAll(".tile .badge").length).toBeLessThanOrEqual(3);
    expect(screen.getByRole("button", { name: "Ask about your shelf" })).toBeTruthy();
    await noViolations(container);
    const tile = screen.getByRole("button", { name: /^chlorine bleach/ });
    fireEvent.click(tile);
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Ask about these (1)" })).toBeTruthy();
    expect(screen.getByText(/1 selected/)).toBeTruthy();
    // Long-press (contextmenu) and ⋯ open the same menu.
    fireEvent.contextMenu(tile);
    expect(screen.getByRole("menuitem", { name: "Remove chlorine bleach" })).toBeTruthy();
    // Focus lands on the first choice; Cancel closes without removing.
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove chlorine bleach");
    fireEvent.click(screen.getByRole("menuitem", { name: "Cancel" }));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByText(/^3 products/)).toBeTruthy();
    fireEvent.contextMenu(tile);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More for chlorine bleach" }));
    await noViolations(container);
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove chlorine bleach" }));
    expect(screen.getByText(/^2 products/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ask about your shelf" })).toBeTruthy();
  });

  it("ask: the dangerous pair is the first suggestion; the card shows the verdict, reason and label line", async () => {
    const s = services({}, US_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask about your shelf" }));
    const first = screen
      .getAllByRole("button")
      .find((b) => b.textContent?.startsWith("Can I use the"));
    expect(first).toBeTruthy();
    fireEvent.click(first as HTMLElement);
    await screen.findByRole("heading", { name: /Don't use these together/ });
    expect(screen.getAllByText(/From the .* label/).length).toBeGreaterThan(0);
    // The label photo beside a quote opens full screen, and closes again.
    fireEvent.click(
      screen.getAllByRole("button", { name: /^See the photo of the/ })[0] as HTMLElement,
    );
    const dialog = screen.getByRole("dialog");
    await noViolations(container);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(dialog).toBeTruthy();
    expect(screen.getByText("Instant · offline-ready")).toBeTruthy();
    await noViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Read aloud" }));
    const parts = vi.mocked(s.voice?.speak)?.mock.calls[0]?.[0] ?? [];
    expect(parts[0]?.text).toContain("Don't use these together");
    expect(parts[0]?.lang).toBe("en");
  });

  it("first aid on a US label: 911 first, then 112 and Poison Control", async () => {
    const s = services({}, US_SHELF);
    render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "my kid got the bleach on their hand" },
    });
    fireEvent.submit(screen.getByLabelText("Your question").closest("form") as HTMLFormElement);
    await screen.findByRole("heading", { name: "What the label says to do" });
    expect(callLinks()).toEqual(["Call 911", "Call 112", "Call Poison Control"]);
  });

  it("first aid with no product: emergency line and call links first, then product chips", async () => {
    const s = services({}, NL_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "someone breathed the fumes, help" },
    });
    fireEvent.submit(screen.getByLabelText("Your question").closest("form") as HTMLFormElement);
    await screen.findByRole("heading", { name: "Which product was it?" });
    expect(screen.getByRole("link", { name: "Call 112" }).getAttribute("href")).toBe("tel:112");
    // Dutch (EU) shelf: both numbers, 112 first.
    expect(callLinks()).toEqual(["Call 112", "Call 911"]);
    await noViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "toilet descaler" }));
    await waitFor(() => expect(s.ask).toHaveBeenCalledTimes(2));
    expect((s.ask as ReturnType<typeof vi.fn>).mock.calls[1]?.[0]).toMatch(
      /It was the toilet descaler/,
    );
  });

  it("on-device line: a download button that starts the download", async () => {
    const s = services({}, US_SHELF);
    render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(screen.getByRole("button", { name: "Get on-device answers" }));
    expect(s.device.download).toHaveBeenCalled();
    await screen.findByText(/Getting the on-device model \(50%\)/);
  });

  it("while the model loads: 'Getting ready… (first time only)' under the question box", async () => {
    const s = services(
      {
        device: {
          subscribe: (l) => {
            l({ kind: "warming" });
            return () => undefined;
          },
          download: vi.fn(async () => undefined),
        },
      },
      US_SHELF,
    );
    render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.getByRole("status").textContent).toBe("Getting ready… (first time only)");
  });

  it("'Which one?' chips show each product's front photo", async () => {
    const two = [
      { ...(US_SHELF[3] as LabelRecord), id: "d1" },
      { ...(US_SHELF[3] as LabelRecord), id: "d2" },
    ];
    const st = memoryStorage();
    st.m.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 2,
        items: two.map((record) => ({
          record,
          front: `${record.id}.jpg`,
          backs: [],
          sample: false,
        })),
      }),
    );
    const { container } = render(<App services={services({ storage: st })} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "How much dish soap do I use?" },
    });
    fireEvent.submit(screen.getByLabelText("Your question").closest("form") as HTMLFormElement);
    await screen.findByRole("heading", { name: "Which one?" });
    expect(container.querySelectorAll(".chip-photo img")).toHaveLength(2);
    await noViolations(container);
  });

  it("add a product: needs both photos, then reads the label and returns to the shelf", async () => {
    const s = services({
      thumbnail: async () => "data:image/jpeg;base64,AA==",
      labelPhoto: async () => "data:image/jpeg;base64,BB==",
    });
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a product" }));
    // Two camera tiles; "Read the label" appears only once both photos are taken.
    expect(screen.queryByRole("button", { name: "Read the label" })).toBeNull();
    const inputs = container.querySelectorAll("input[type=file]");
    expect(inputs).toHaveLength(2);
    expect(inputs[0]?.getAttribute("capture")).toBe("environment");
    await noViolations(container);
    const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
    fireEvent.change(inputs[0] as Element, { target: { files: [f] } });
    expect(screen.queryByRole("button", { name: "Read the label" })).toBeNull();
    expect(screen.getByText("Now the back label.")).toBeTruthy();
    fireEvent.change(inputs[1] as Element, { target: { files: [f] } });
    expect(screen.getAllByText("Retake")).toHaveLength(2);
    await noViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Read the label" }));
    await screen.findByText("Your cleaning shelf");
    expect(s.scan).toHaveBeenCalled();
    const m = (s.storage as ReturnType<typeof memoryStorage>).m;
    await waitFor(() => expect(m.get(STORAGE_KEY)).toContain("BB=="));
    const saved = JSON.parse(m.get(STORAGE_KEY) ?? "{}");
    expect(saved.items[0]).toMatchObject({
      front: "data:image/jpeg;base64,AA==",
      backs: ["data:image/jpeg;base64,BB=="],
    });
  });

  it("a scan that fails shows what to do", async () => {
    const s = services({
      scan: async () => {
        throw new Error(
          "I couldn't read that label. Try again with the back label flat and in focus.",
        );
      },
    });
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a product" }));
    const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
    for (const input of container.querySelectorAll("input[type=file]"))
      fireEvent.change(input, { target: { files: [f] } });
    fireEvent.click(screen.getByRole("button", { name: "Read the label" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to shelf" }));
  });

  it("a product already on the shelf: Replace or Keep both", async () => {
    const again = { ...(US_SHELF[0] as LabelRecord), id: "p-again" } as unknown as ScannedLabel;
    const add = async (container: Element) => {
      fireEvent.click(screen.getByRole("button", { name: "Add a product" }));
      const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
      for (const input of container.querySelectorAll("input[type=file]"))
        fireEvent.change(input, { target: { files: [f] } });
      fireEvent.click(screen.getByRole("button", { name: "Read the label" }));
      await screen.findByRole("alertdialog", { name: "Already on your shelf" });
    };
    const s = services({ scan: vi.fn(async () => again) }, US_SHELF.slice(0, 3));
    const { container, unmount } = render(<App services={s} />);
    await add(container);
    expect(screen.getByText(/looks like the chlorine bleach you added before/)).toBeTruthy();
    await noViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Replace" }));
    expect(screen.getByText(/^3 products/)).toBeTruthy();
    unmount();

    const s2 = services({ scan: vi.fn(async () => again) }, US_SHELF.slice(0, 3));
    const second = render(<App services={s2} />);
    await add(second.container);
    fireEvent.click(screen.getByRole("button", { name: "Keep both" }));
    expect(screen.getByText(/^4 products/)).toBeTruthy();
  });

  it("an answer for another selection collapses into a labelled earlier row", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: q.includes("min-width"),
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      })),
    );
    try {
      const { container } = render(<App services={services({}, US_SHELF)} />);
      await waitFor(() => expect(container.querySelector(".columns")).toBeTruthy());
      fireEvent.click(screen.getByRole("button", { name: /^chlorine bleach/ }));
      fireEvent.click(screen.getByRole("button", { name: /^glass cleaner/ }));
      const chip = screen.getByRole("button", {
        name: "Can I use the chlorine bleach and the glass cleaner together?",
      });
      fireEvent.click(chip);
      await screen.findByRole("heading", { name: "Don't use these together" });
      expect(container.querySelector(".earlier")).toBeNull();
      // Change the selection: the verdict is no longer shown as current.
      fireEvent.click(screen.getByRole("button", { name: /^dish soap/ }));
      const row = container.querySelector("details.earlier") as HTMLDetailsElement;
      expect(row).toBeTruthy();
      expect(row.open).toBe(false);
      expect(row.querySelector("summary")?.textContent).toMatch(
        /^Earlier answer: (chlorine bleach \+ glass cleaner|glass cleaner \+ chlorine bleach)$/,
      );
      expect(container.querySelectorAll(".answer").length).toBe(
        row.querySelectorAll(".answer").length,
      );
      await noViolations(container);
      // Back to the same selection: current again.
      fireEvent.click(screen.getByRole("button", { name: /^dish soap/ }));
      expect(container.querySelector(".earlier")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("only the shelf card shortens a name: verdict, Why rows and Read aloud use the full name", async () => {
    const long = "heavy duty toilet bowl cleaner gel with fresh scent";
    const shelf = US_SHELF.map((r) => (r.id === "us-toilet" ? { ...r, name: long } : r));
    const s = services({}, shelf);
    const { container } = render(<App services={s} />);
    const tileName = container.querySelector(".tile-name[aria-hidden=true]");
    expect(tileName?.textContent).not.toBe(long);
    expect(screen.getByRole("button", { name: new RegExp(`^${long}`) })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.input(screen.getByLabelText("Your question"), {
      target: { value: "Can I use the chlorine bleach and the toilet bowl cleaner together?" },
    });
    fireEvent.submit(screen.getByLabelText("Your question").closest("form") as HTMLFormElement);
    await screen.findByRole("heading", { name: "Don't use these together" });
    const card = container.querySelector(".answer") as HTMLElement;
    expect(card.querySelector(".verdict-card")?.textContent).toContain(long);
    const why = [...card.querySelectorAll(".quote figcaption")].map((f) => f.textContent);
    expect(why).toContain(`From the ${long} label`);
    fireEvent.click(screen.getByRole("button", { name: "Read aloud" }));
    const spoken = vi.mocked(s.voice?.speak)?.mock.calls[0]?.[0] ?? [];
    expect(spoken.map((p) => p.text).join(" ")).toContain(long);
    expect(card.textContent).not.toContain("…");
  });

  it("reading the label shows progress", async () => {
    let done: (v: never) => void = () => undefined;
    const s = services({ scan: () => new Promise<never>((r) => (done = r)) });
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Add a product" }));
    const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
    const inputs = container.querySelectorAll("input[type=file]");
    fireEvent.change(inputs[0] as Element, { target: { files: [f] } });
    fireEvent.change(inputs[1] as Element, { target: { files: [f] } });
    fireEvent.click(screen.getByRole("button", { name: "Read the label" }));
    expect(screen.getByRole("status").textContent).toMatch(/Reading the label… about 20 s/);
    expect(screen.queryByRole("button", { name: "Read the label" })).toBeNull();
    void done;
  });

  it("desktop: shelf and ask side by side, no axe violations", async () => {
    const mm = vi.fn((q: string) => ({
      matches: q.includes("min-width"),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    vi.stubGlobal("matchMedia", mm);
    try {
      const { container } = render(<App services={services({}, US_SHELF)} />);
      await waitFor(() => expect(container.querySelector(".columns")).toBeTruthy());
      expect(screen.getByText("Your cleaning shelf")).toBeTruthy();
      expect(screen.getByText("Ask about your shelf")).toBeTruthy();
      expect(screen.queryByRole("navigation", { name: "Screens" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /^chlorine bleach/ }));
      expect(screen.getByRole("list", { name: "Asking about" }).textContent).toContain(
        "chlorine bleach",
      );
      await noViolations(container);
      // "+ Add a product" in the shelf header; no dashed tile in the grid.
      expect(container.querySelector(".shelf-head .head-add")).toBeTruthy();
      expect(container.querySelector(".tile-add")).toBeNull();
      fireEvent.click(container.querySelector(".shelf-head .head-add") as HTMLButtonElement);
      expect(screen.getByRole("heading", { name: "Add a product" })).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("hazard badge", () => {
  const withSignal = (value: "DANGER" | "WARNING" | "CAUTION", printed: string | null = null) => ({
    ...(US_SHELF[0] as LabelRecord),
    signalWord: { value, printed, confidence: 0.95 },
  });

  it("shape as well as colour: diamond for DANGER, triangle for WARNING, none for CAUTION", () => {
    const danger = render(<HazardBadge r={withSignal("DANGER", "Gevaar")} />).container;
    expect(danger.querySelector(".badge-danger .badge-icon rect")).toBeTruthy();
    // The word printed on that label leads; the screen language's word is underneath.
    expect(danger.textContent).toBe("GevaarDanger");
    const warning = render(<HazardBadge r={withSignal("WARNING")} />).container;
    expect(warning.querySelector(".badge-warning .badge-icon path")).toBeTruthy();
    expect(warning.querySelector(".badge-icon rect")).toBeNull();
    const corrosive = render(
      <HazardBadge
        r={{
          ...(NL_SHELF[0] as LabelRecord),
          signalWord: { value: null, printed: null, confidence: 0.9 },
          pictograms: { value: ["GHS05"], confidence: 0.9 },
        }}
      />,
    ).container;
    expect(corrosive.querySelector(".badge-danger .badge-icon rect")).toBeTruthy();
    expect(corrosive.textContent).toBe("Corrosive");
    const caution = render(<HazardBadge r={withSignal("CAUTION")} />).container;
    expect(caution.querySelector(".badge-plain")).toBeTruthy();
    expect(caution.querySelector(".badge-icon")).toBeNull();
  });

  it("on a Spanish screen a US label keeps its printed DANGER, with Peligro underneath", () => {
    const es = render(
      <LangContext.Provider value={{ lang: "es", translate: null }}>
        <HazardBadge r={withSignal("DANGER", "DANGER")} />
      </LangContext.Provider>,
    ).container;
    expect(es.querySelector(".badge-word")?.textContent).toBe("DANGER");
    expect(es.querySelector(".badge-printed")?.textContent).toBe("Peligro");
    expect(es.querySelector(".badge-printed")?.getAttribute("lang")).toBe("es");
  });
});
