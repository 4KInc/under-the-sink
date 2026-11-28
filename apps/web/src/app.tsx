import type { LabelRecord, ScannedLabel } from "@sink/core";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { DeviceAiState } from "./ai/availability";
import type { AskResult } from "./ask/pipeline";
import { loadShelf, samplesFrom, saveShelf, type ShelfItem } from "./shelf/store";
import { AddScreen } from "./ui/AddScreen";
import { AskScreen } from "./ui/AskScreen";
import { ShelfScreen } from "./ui/ShelfScreen";

export interface DeviceLike {
  subscribe(listener: (s: DeviceAiState) => void): () => void;
  download(): Promise<unknown>;
  /** Load the model before the first question (only when it is already on the device). */
  warmUp?(): Promise<void>;
}

export interface Services {
  ask(question: string, shelf: readonly LabelRecord[]): Promise<AskResult>;
  scan(photos: readonly Blob[], id: string): Promise<ScannedLabel>;
  device: DeviceLike;
  loadSamples(): Promise<unknown>;
  thumbnail?(photo: Blob): Promise<string>;
  storage?: Pick<Storage, "getItem" | "setItem">;
  speak?: ((text: string) => void) | null;
}

type Screen = "shelf" | "add" | "ask";

export function App({ services }: { services: Services }) {
  const storage = services.storage ?? localStorage;
  const [items, setItems] = useState<ShelfItem[]>(() => loadShelf(storage));
  const [screen, setScreen] = useState<Screen>("shelf");
  const [device, setDevice] = useState<DeviceAiState>({ kind: "checking" });
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const shelf = useMemo(() => items.map((i) => i.record), [items]);

  useEffect(() => services.device.subscribe(setDevice), [services.device]);
  useEffect(() => saveShelf(items, storage), [items, storage]);
  useEffect(() => {
    if (screen === "ask" && device.kind === "ready") void services.device.warmUp?.();
  }, [screen, device.kind, services.device]);

  const update = (next: ShelfItem[]) => setItems(next);

  async function samples() {
    try {
      const s = samplesFrom(await services.loadSamples());
      if (s.length === 0) throw new Error("empty");
      update(s);
      setSamplesError(null);
    } catch {
      setSamplesError("The sample shelf isn't included in this copy of the app.");
    }
  }

  return (
    <div class="app">
      <header class="top">
        <h1>Under the Sink</h1>
        {items.length > 0 ? (
          <nav aria-label="Screens">
            <button
              type="button"
              class="tab"
              aria-current={screen === "shelf" ? "page" : undefined}
              onClick={() => setScreen("shelf")}
            >
              Shelf
            </button>
            <button
              type="button"
              class="tab"
              aria-current={screen === "ask" ? "page" : undefined}
              onClick={() => setScreen("ask")}
            >
              Ask
            </button>
          </nav>
        ) : null}
      </header>
      <main>
        {screen === "shelf" ? (
          <ShelfScreen
            items={items}
            onAdd={() => setScreen("add")}
            onAsk={() => setScreen("ask")}
            onSamples={() => void samples()}
            onRemove={(id) => update(items.filter((i) => i.record.id !== id))}
            samplesError={samplesError}
          />
        ) : null}
        {screen === "add" ? (
          <AddScreen
            scan={(p, id) => services.scan(p, id)}
            makeThumb={(p) => (services.thumbnail ? services.thumbnail(p) : Promise.resolve(null))}
            onCancel={() => setScreen("shelf")}
            onAdded={(r, thumb) => {
              update([...items, { record: r, thumb, sample: false }]);
              setScreen("shelf");
            }}
          />
        ) : null}
        {screen === "ask" ? (
          <AskScreen
            shelf={shelf}
            device={device}
            onDownload={() => void services.device.download()}
            speak={services.speak ?? null}
            ask={async (q) => (await services.ask(q, shelf)).answer}
          />
        ) : null}
      </main>
      <footer class="bottom">
        <p>
          I only go by what the labels say. I'm not a substitute for the label or for Poison
          Control.
        </p>
      </footer>
    </div>
  );
}
