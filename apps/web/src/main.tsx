import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./app";
import { createServices } from "./ask/env";
import { onDeviceDetector } from "./lang/choose";
import { browserEars, browserVoice } from "./lang/speech";
import { onDeviceTranslator } from "./lang/translate";
import { labelPhoto, thumbnail } from "./scan/scan";

const root = document.getElementById("app");
if (root)
  render(
    <App
      services={{
        ...createServices(),
        thumbnail,
        labelPhoto,
        voice: browserVoice(),
        ears: browserEars(),
        detect: onDeviceDetector(),
        translator: onDeviceTranslator(),
        languages: navigator.languages,
        base: import.meta.env.BASE_URL,
      }}
    />,
    root,
  );

// Installable and offline (production only): the shell, sample shelves and first aid.
if (import.meta.env.PROD && "serviceWorker" in navigator)
  addEventListener("load", () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => undefined);
  });
