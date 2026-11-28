import { composeAnswer, type LabelRecord, type ScannedLabel } from "@sink/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/preact";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { App, type Services } from "../src/app";
import type { DeviceAiState } from "../src/ai/availability";
import { STORAGE_KEY } from "../src/shelf/store";
import { NL_SHELF, US_SHELF } from "../../../packages/sink-core/test/fixtures";

function memoryStorage(seed: LabelRecord[] = []) {
  const m = new Map<string, string>();
  if (seed.length)
    m.set(
      STORAGE_KEY,
      JSON.stringify({
        v: 2,
        items: seed.map((record) => ({
          record,
          front: null,
          backs: [`${record.id}-back.jpg`],
          sample: true,
        })),
      }),
    );
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}

function services(over: Partial<Services> = {}, seed: LabelRecord[] = []): Services {
  let listener: ((s: DeviceAiState) => void) | null = null;
  return {
    ask: vi.fn(async (q: string, shelf: readonly LabelRecord[]) => ({
      answer: composeAnswer(q, shelf, null, "on_device"),
      path: "core-only" as const,
      latencyMs: 1,
      ranOn: "none" as const,
      modelProblem: "no-model" as const,
      problemDetail: null,
      deviceProblem: null,
      model: null,
    })),
    scan: vi.fn(async () => US_SHELF[0] as unknown as ScannedLabel),
    device: {
      subscribe: (l) => {
        listener = l;
        l({ kind: "downloadable" });
        return () => (listener = null);
      },
      download: vi.fn(async () => listener?.({ kind: "downloading", progress: 0.5 })),
    },
    loadSamples: vi.fn(async () => []),
    storage: memoryStorage(seed),
    speak: vi.fn(),
    ...over,
  };
}

const noViolations = async (el: Element) => {
  const r = await axe.run(el, { rules: { region: { enabled: false } } });
  expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
};

describe("App", () => {
  it("empty shelf: title, add and sample buttons, no axe violations", async () => {
    const { container } = render(<App services={services()} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Under the Sink");
    await screen.findByRole("button", { name: "Try the US sample shelf" });
    expect(screen.getByRole("button", { name: "Add a product" })).toBeTruthy();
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
    fireEvent.click(await screen.findByRole("button", { name: "Try the Dutch sample shelf" }));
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
    render(<App services={services({ loadSamples: async () => raw })} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try the US sample shelf" }));
    await screen.findByText("Your cleaning shelf");
    expect(screen.getByRole("img", { name: /^Front of the/ }).getAttribute("src")).toBe(
      "/samples/s1-front.jpg",
    );
    fireEvent.click(screen.getByRole("button", { name: "Switch to the Dutch sample shelf" }));
    await screen.findByRole("button", { name: /^Remove ontkalker/ });
  });

  it("shelf lists products with hazard words; remove works", async () => {
    const s = services({}, US_SHELF.slice(0, 3));
    const { container } = render(<App services={s} />);
    expect(screen.getByText(/^3 products/)).toBeTruthy();
    expect(screen.getAllByText("bleach").length).toBeGreaterThan(0);
    await noViolations(container);
    fireEvent.click(screen.getByRole("button", { name: "Remove chlorine bleach" }));
    expect(screen.getByText(/^2 products/)).toBeTruthy();
  });

  it("ask: the dangerous pair is the first suggestion; the card shows the verdict, reason and label line", async () => {
    const s = services({}, US_SHELF);
    const { container } = render(<App services={s} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask about these" }));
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
    expect(s.speak).toHaveBeenCalledWith(expect.stringContaining("Don't use these together"));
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
    const read = screen.getByRole("button", { name: "Read the label" }) as HTMLButtonElement;
    expect(read.disabled).toBe(true);
    await noViolations(container);
    const f = new File(["x"], "a.jpg", { type: "image/jpeg" });
    for (const input of container.querySelectorAll("input[type=file]"))
      fireEvent.change(input, { target: { files: [f] } });
    fireEvent.click(read);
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
    fireEvent.click(screen.getByRole("button", { name: "Back to shelf" }));
  });
});
