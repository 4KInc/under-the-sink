import { duplicateOf } from "./shelf/duplicate";
import {
  LOCALES,
  safetyStrings,
  type AnswerLang,
  type LabelRecord,
  type ScannedLabel,
} from "@sink/core";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import type { DeviceAiState } from "./ai/availability";
import type { AskResult } from "./ask/pipeline";
import { startLanguage, type SecondOpinion } from "./lang/choose";
import type { Ears, Voice, VoiceInfo } from "./lang/speech";
import type { Translate } from "./lang/translate";
import {
  isFirstVisit,
  loadShelf,
  sampleShelves,
  saveShelf,
  type SampleShelf,
  type ShelfItem,
} from "./shelf/store";
import { AddScreen } from "./ui/AddScreen";
import { LangContext } from "./ui/lang";
import { AskScreen } from "./ui/AskScreen";
import { useMedia } from "./ui/hooks";
import { Mark } from "./ui/Mark";
import { SamplesMenu } from "./ui/SamplesMenu";
import { ShelfScreen } from "./ui/ShelfScreen";

export interface DeviceLike {
  subscribe(listener: (s: DeviceAiState) => void): () => void;
  download(): Promise<unknown>;
  /** Load the model before the first question (only when it is already on the device). */
  warmUp?(): Promise<void>;
}

export interface Services {
  ask(
    question: string,
    shelf: readonly LabelRecord[],
    selected?: readonly string[],
  ): Promise<AskResult>;
  scan(photos: readonly Blob[], id: string): Promise<ScannedLabel>;
  device: DeviceLike;
  loadSamples(): Promise<unknown>;
  thumbnail?(photo: Blob): Promise<string>;
  labelPhoto?(photo: Blob): Promise<string>;
  storage?: Pick<Storage, "getItem" | "setItem">;
  /** Read aloud, with a voice per language (null: no speech synthesis). */
  voice?: Voice | null;
  /** Speech recognition (null: none). */
  ears?: Ears | null;
  /** Chrome's on-device Language Detector. */
  detect?: ((text: string) => Promise<SecondOpinion | null>) | null;
  /** Chrome's on-device Translator, for printed label lines only. */
  translator?: {
    prepare(pairs: readonly (readonly [string, string])[]): void;
    translate: Translate;
  } | null;
  /** The browser's languages (navigator.languages), for the first answer language. */
  languages?: readonly string[];
  base?: string;
}

type Screen = "shelf" | "add" | "ask";

export function App({ services }: { services: Services }) {
  const storage = services.storage ?? localStorage;
  // A first visit (nothing ever saved on this device) opens on a sample shelf, so there's something to
  // ask about straight away. Emptying the shelf later is remembered: it never refills by itself.
  const [firstVisit] = useState(() => isFirstVisit(storage));
  const [items, setItems] = useState<ShelfItem[]>(() => loadShelf(storage));
  const [screen, setScreen] = useState<Screen>("shelf");
  const [device, setDevice] = useState<DeviceAiState>({ kind: "checking" });
  const [samples, setSamples] = useState<SampleShelf[] | null>(null);
  const [samplesMissing, setSamplesMissing] = useState(false);
  const [saveProblem, setSaveProblem] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [lang, setLang] = useState<AnswerLang>(() => startLanguage(services.languages ?? ["en"]));
  const [voices, setVoices] = useState<VoiceInfo[]>(() => services.voice?.voices() ?? []);
  useEffect(
    () => services.voice?.onChange(() => setVoices(services.voice?.voices() ?? [])),
    [services.voice],
  );
  // Two columns on a wide screen: the shelf on the left, asking on the right.
  const wide = useMedia("(min-width: 64rem)");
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

  const autoLoaded = useRef(false);
  useEffect(() => {
    if (!firstVisit || autoLoaded.current || !samples || samples.length === 0) return;
    autoLoaded.current = true;
    if (items.length > 0) return;
    const pick = samples.find((s) => s.id === (lang === "nl" ? "nl" : "us")) ?? samples[0];
    if (pick) setItems(pick.items);
  }, [firstVisit, samples]);

  function useSample(id: string) {
    const s = samples?.find((x) => x.id === id);
    if (!s) {
      setSamplesMissing(true);
      return;
    }
    setItems(s.items);
    setSelected([]);
    setSamplesMissing(false);
    setScreen("shelf");
  }

  const ui = LOCALES[lang].ui;
  // Screen text follows the answer language; the page's own lang too, for screen readers.
  useEffect(() => {
    document.documentElement.lang = LOCALES[lang].tag;
  }, [lang]);
  const sampleName = (s: { id: string; name: string }) =>
    s.id === "us" ? ui.sampleUs : s.id === "nl" ? ui.sampleNl : s.name;
  const sampleList =
    samples === null ? null : samples.map((s) => ({ id: s.id, name: sampleName(s) }));
  const toggle = (id: string) =>
    setSelected((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  const left =
    screen === "add" ? (
      <AddScreen
        scan={(p, id) => services.scan(p, id)}
        photos={async (front, back) => ({
          front: services.thumbnail ? await services.thumbnail(front).catch(() => null) : null,
          back: services.labelPhoto ? await services.labelPhoto(back).catch(() => null) : null,
        })}
        onCancel={() => setScreen("shelf")}
        duplicateOf={(r) => duplicateOf(r, items)}
        onAdded={(r, front, back, replace) => {
          const item = { record: r, front, backs: back ? [back] : [], sample: false };
          // Replace keeps the old product's place on the shelf (and its selection).
          setItems(
            replace ? items.map((i) => (i.record.id === replace ? item : i)) : [...items, item],
          );
          if (replace) setSelected((xs) => xs.map((x) => (x === replace ? r.id : x)));
          setScreen("shelf");
        }}
      />
    ) : (
      <ShelfScreen
        items={items}
        selected={selected}
        samples={sampleList}
        wide={wide}
        onToggle={toggle}
        onAdd={() => setScreen("add")}
        onAsk={() => setScreen("ask")}
        onSample={useSample}
        onRemove={(id) => {
          setItems(items.filter((i) => i.record.id !== id));
          setSelected((xs) => xs.filter((x) => x !== id));
        }}
        samplesError={samplesMissing ? ui.samplesMissing : null}
        saveProblem={saveProblem}
      />
    );
  const ask = (
    <AskScreen
      items={items}
      selected={selected}
      device={device}
      wide={wide}
      onDownload={() => void services.device.download()}
      onClearSelection={() => setSelected([])}
      speak={services.voice ? (parts) => services.voice?.speak(parts) : null}
      ask={async (q) => (await services.ask(q, shelf, selected)).answer}
      lang={lang}
      onLang={setLang}
      detect={services.detect ?? null}
      ears={services.ears ?? null}
      voices={voices}
      translate={services.translator?.translate ?? null}
      prepareTranslation={(pairs) => services.translator?.prepare(pairs)}
    />
  );
  const twoColumns = wide && items.length > 0;

  return (
    <LangContext.Provider value={{ lang, translate: null }}>
      <div class={twoColumns ? "app app-wide" : "app"}>
        <header class="top">
          <div class="brand">
            <Mark size={36} />
            <h1>Under the Sink</h1>
          </div>
          {items.length > 0 ? <SamplesMenu samples={sampleList} onPick={useSample} /> : null}
          {items.length > 0 && !twoColumns ? (
            <nav aria-label={ui.screensNav} class="tabs">
              <button
                type="button"
                class="tab"
                aria-current={screen !== "ask" ? "page" : undefined}
                onClick={() => setScreen("shelf")}
              >
                {ui.tabShelf}
              </button>
              <button
                type="button"
                class="tab"
                aria-current={screen === "ask" ? "page" : undefined}
                onClick={() => setScreen("ask")}
              >
                {ui.tabAsk}
              </button>
            </nav>
          ) : null}
        </header>
        {twoColumns ? (
          <main class="columns">
            <div class="col col-shelf">{left}</div>
            <div class="col col-ask">{ask}</div>
          </main>
        ) : (
          <main>{screen === "ask" && items.length > 0 ? ask : left}</main>
        )}
        <footer class="bottom">
          <p lang={lang}>{safetyStrings(lang).disclaimer}</p>
        </footer>
      </div>
    </LangContext.Provider>
  );
}
