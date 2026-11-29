import { describe, expect, it } from "vitest";
import { containsSafetyClaim, hazardBadge, type LabelRecord } from "../src/index.js";
import { ALL, bleachGel, dishNL, drainLye, glass, handSoapUnknown, product } from "./fixtures.js";

const withLabel = (
  r: LabelRecord,
  signal: LabelRecord["signalWord"]["value"],
  printed: string | null,
  pictograms: string[],
): LabelRecord => ({
  ...r,
  signalWord: { value: signal, printed, confidence: 0.9 },
  pictograms: { value: pictograms, confidence: 0.9 },
});

// Vectors: [what it is, record, expected badge (tone, label, printed, icon) or null].
const VECTORS: [string, LabelRecord, ReturnType<typeof hazardBadge>][] = [
  [
    "Dutch bleach gel as read: no signal word captured, GHS05 printed",
    withLabel(bleachGel, null, null, ["GHS05"]),
    { tone: "danger", label: "Corrosive", printed: null, icon: "diamond" },
  ],
  [
    "signal word wins over pictograms, printed word kept",
    withLabel(bleachGel, "DANGER", "Gevaar", ["GHS05", "GHS09"]),
    { tone: "danger", label: "DANGER", printed: "Gevaar", icon: "diamond" },
  ],
  [
    "WARNING (Waarschuwing) wins over a red pictogram",
    withLabel(bleachGel, "WARNING", "Waarschuwing", ["GHS05"]),
    { tone: "warning", label: "WARNING", printed: "Waarschuwing", icon: "triangle" },
  ],
  [
    "CAUTION: outlined grey, no icon",
    withLabel(glass, "CAUTION", "CAUTION", []),
    { tone: "plain", label: "CAUTION", printed: null, icon: null },
  ],
  [
    "most severe pictogram first: toxic over irritant",
    withLabel(glass, null, null, ["GHS07", "GHS06"]),
    { tone: "danger", label: "Toxic", printed: null, icon: "diamond" },
  ],
  [
    "health hazard",
    withLabel(glass, null, null, ["ghs 08"]),
    { tone: "danger", label: "Health hazard", printed: null, icon: "diamond" },
  ],
  [
    "irritant only (code written loosely)",
    withLabel(dishNL, null, null, ["GHS7"]),
    { tone: "warning", label: "Irritant", printed: null, icon: "triangle" },
  ],
  [
    "environment only",
    withLabel(dishNL, null, null, ["GHS09"]),
    { tone: "warning", label: "Environment", printed: null, icon: "triangle" },
  ],
  [
    "bleach with neither signal word nor pictogram: Check label",
    withLabel(bleachGel, null, null, []),
    { tone: "warning", label: "Check label", printed: null, icon: "triangle" },
  ],
  [
    "drain cleaner with neither: Check label",
    withLabel(drainLye, null, null, []),
    { tone: "warning", label: "Check label", printed: null, icon: "triangle" },
  ],
  [
    "ammonia with neither: Check label",
    product({ id: "x-amm", name: "ammonia cleaner", classes: ["ammonia"] }),
    { tone: "warning", label: "Check label", printed: null, icon: "triangle" },
  ],
  [
    "acid with an unmapped pictogram only (flammable): Check label",
    withLabel(product({ id: "x-acid", name: "descaler", classes: ["acid"] }), null, null, [
      "GHS02",
    ]),
    { tone: "warning", label: "Check label", printed: null, icon: "triangle" },
  ],
  [
    "unknown contents: Can't confirm, whatever is printed",
    withLabel(handSoapUnknown, "DANGER", "DANGER", ["GHS05"]),
    { tone: "uncertain", label: "Can't confirm", printed: null, icon: null },
  ],
  ["mild soap with nothing printed: no badge", withLabel(dishNL, null, null, []), null],
];

describe("hazard badge", () => {
  it.each(VECTORS)("%s", (_, r, want) => expect(hazardBadge(r)).toEqual(want));

  it("never nothing for bleach, acid, ammonia or drain cleaners", () => {
    for (const r of ALL) {
      const strong =
        r.isDrainCleaner.value ||
        r.hazardClasses.value.some((c) => ["hypochlorite", "acid", "ammonia"].includes(c));
      if (strong) expect(hazardBadge(r), r.id).not.toBeNull();
    }
  });

  it("no badge reads as a safety claim", () => {
    const labels = [...VECTORS.map(([, r]) => r), ...ALL].flatMap((r) => {
      const b = hazardBadge(r);
      return b ? [b.label, b.printed ?? ""] : [];
    });
    for (const t of labels) expect(containsSafetyClaim(t), t).toBe(false);
  });
});
