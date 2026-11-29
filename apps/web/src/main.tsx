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
