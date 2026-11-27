import { describe, expect, it } from "vitest";
import { HAZARD_CLASSES, LOW_CONFIDENCE, SIGNAL_WORDS } from "../src/index.js";

describe("record schema", () => {
  it("lists every hazard class the label reader may return, including unknown", () => {
    expect(HAZARD_CLASSES).toContain("hypochlorite");
    expect(HAZARD_CLASSES).toContain("unknown");
    expect(new Set(HAZARD_CLASSES).size).toBe(HAZARD_CLASSES.length);
  });

  it("uses the US signal words and a low-confidence floor", () => {
    expect(SIGNAL_WORDS).toEqual(["DANGER", "WARNING", "CAUTION"]);
    expect(LOW_CONFIDENCE).toBeGreaterThan(0.5);
  });
});
