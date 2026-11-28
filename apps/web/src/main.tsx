import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./app";
import { createServices } from "./ask/env";
import { labelPhoto, thumbnail } from "./scan/scan";

function speaker(): ((text: string) => void) | null {
  if (!("speechSynthesis" in window)) return null;
  return (text) => {
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };
}

const root = document.getElementById("app");
if (root)
  render(
    <App
      services={{
        ...createServices(),
        thumbnail,
        labelPhoto,
        speak: speaker(),
        base: import.meta.env.BASE_URL,
      }}
    />,
    root,
  );
