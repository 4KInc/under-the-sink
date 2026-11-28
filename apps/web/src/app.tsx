import type { LabelRecord, ScannedLabel } from "@sink/core";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { DeviceAiState } from "./ai/availability";
import type { AskResult } from "./ask/pipeline";
import {
  loadShelf,
  sampleShelves,
  saveShelf,
  type SampleShelf,
  type ShelfItem,
} from "./shelf/store";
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
  labelPhoto?(photo: Blob): Promise<string>;
  storage?: Pick<Storage, "getItem" | "setItem">;
  speak?: ((text: string) => void) | null;
  base?: string;
}

type Screen = "shelf" | "add" | "ask";

export function App({ services }: { services: Services }) {
  const storage = services.storage ?? localStorage;
  const [items, setItems] = useState<ShelfItem[]>(() => loadShelf(storage));
  const [screen, setScreen] = useState<Screen>("shelf");
  const [device, setDevice] = useState<DeviceAiState>({ kind: "checking" });
  const [samples, setSamples] = useState<SampleShelf[] | null>(null);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [saveProblem, setSaveProblem] = useState(false);
  const shelf = useMemo(() => items.map((i) => i.record), [items]);

  useEffect(() => services.device.subscribe(setDevice), [services.device]);
  useEffect(() => setSaveProblem(!saveShelf(items, storage)), [items, storage]);
  useEffect(() => {
    // Load the on-device model as soon as the app opens, so the first question is quick.
    if (device.kind === "ready") void services.device.warmUp?.();
  }, [device.kind, services.device]);
  useEffect(() => {
    services
      .loadSamples()
      .then((json) => setSamples(sampleShelves(json, services.base ?? "/")))
      .catch(() => setSamples([]));
  }, [services]);

  function useSample(id: string) {
    const s = samples?.find((x) => x.id === id);
    if (!s) {
      setSamplesError("The sample shelves aren't included in this copy of the app.");
      return;
    }
    setItems(s.items);
    setSamplesError(null);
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
            samples={samples === null ? null : samples.map((s) => ({ id: s.id, name: s.name }))}
            onAdd={() => setScreen("add")}
            onAsk={() => setScreen("ask")}
            onSample={useSample}
            onRemove={(id) => setItems(items.filter((i) => i.record.id !== id))}
            samplesError={samplesError}
            saveProblem={saveProblem}
          />
        ) : null}
        {screen === "add" ? (
          <AddScreen
            scan={(p, id) => services.scan(p, id)}
            photos={async (front, back) => ({
              front: services.thumbnail ? await services.thumbnail(front).catch(() => null) : null,
              back: services.labelPhoto ? await services.labelPhoto(back).catch(() => null) : null,
            })}
            onCancel={() => setScreen("shelf")}
            onAdded={(r, front, back) => {
              setItems([...items, { record: r, front, backs: back ? [back] : [], sample: false }]);
              setScreen("shelf");
            }}
          />
        ) : null}
        {screen === "ask" ? (
          <AskScreen
            items={items}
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
