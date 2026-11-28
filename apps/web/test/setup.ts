import { cleanup } from "@testing-library/preact";
import { afterEach, beforeEach, vi } from "vitest";

// Phone width by default; the desktop test stubs its own matchMedia.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
