/**
 * The evidence rule: a hazard class read from a label is kept only with printed evidence for it;
 * anything else becomes "unknown" ("I can't confirm what's in …"). Never upgrades.
 */
import { describe, expect, it } from "vitest";
import { checkMix, fromRawLabel } from "../src/index.js";
import { EVIDENCE_RAWS } from "./fixtures.js";

const rec = (k: keyof typeof EVIDENCE_RAWS) =>
  fromRawLabel(JSON.parse(JSON.stringify(EVIDENCE_RAWS[k])), `ev-${k}`);

describe("evidence rule on cloud label records", () => {
  it("orange hand soap with nothing printed → unknown → I can't confirm", () => {
    const soap = rec("orangeSoap");
    expect(soap.hazardClasses.value).toEqual(["unknown"]);
    expect(soap.hazardClasses.confidence).toBe(0);
    expect(soap.hazardDropped).toEqual(["enzyme_or_surfactant"]);
    const r = checkMix([rec("bleachGel"), soap]);
    expect(r.verdict).toBe("cant_confirm");
    expect(r.reasons.join(" ")).toContain("I can't confirm what's in hand soap");
  });

  it("bleach gel keeps hypochlorite (signal word + printed hypochlorite)", () => {
    const g = rec("bleachGel");
    expect(g.hazardClasses.value).toEqual(["hypochlorite"]);
    expect(g.hazardDropped).toEqual([]);
    expect(g.hazardBasis?.[0]).toMatchObject({ hazardClass: "hypochlorite", source: "signalWord" });
  });

  it("a pictogram-only label keeps the class the pictogram covers, not others", () => {
    const p = rec("pictogramOnly");
    expect(p.hazardClasses.value).toEqual(["acid", "unknown"]);
    expect(p.hazardBasis).toEqual([{ hazardClass: "acid", source: "pictogram", text: "GHS05" }]);
    expect(p.hazardDropped).toEqual(["solvent"]);
  });

  it("acid claimed with no printed evidence → unknown", () => {
    const a = rec("acidNoEvidence");
    expect(a.hazardClasses.value).toEqual(["unknown"]);
    expect(checkMix([rec("bleachGel"), a]).verdict).toBe("cant_confirm");
  });

  it("printed ingredients count, in compounds, and look-alikes don't", () => {
    const l = rec("lacticAcid");
    expect(l.hazardClasses.value).toEqual(["acid"]);
    expect(l.hazardBasis?.[0]?.source).toBe("activeIngredients");
    // bleach gel + lactic-acid spray is still "Don't use these together"
    expect(checkMix([rec("bleachGel"), l]).verdict).toBe("dont_use_together");

    const o = rec("oxygenBleach");
    expect(o.hazardClasses.value).toEqual(["hydrogen_peroxide", "enzyme_or_surfactant", "unknown"]);
    expect(o.hazardDropped).toEqual(["acid", "hypochlorite"]);

    const q = rec("quatsNotAmmonia");
    expect(q.hazardClasses.value).toEqual(["quaternary_ammonium", "unknown"]);
    expect(q.hazardDropped).toEqual(["ammonia"]);
  });

  it("a printed hazard statement naming it counts", () => {
    const h = rec("hStatementOnly");
    expect(h.hazardClasses.value).toEqual(["hypochlorite"]);
    expect(h.hazardBasis?.[0]?.source).toBe("hStatements");
  });

  it("never upgrades: a class the reader didn't claim is never added", () => {
    const g = fromRawLabel(
      { ...JSON.parse(JSON.stringify(EVIDENCE_RAWS.bleachGel)), hazardClasses: [] },
      "x",
    );
    expect(g.hazardClasses.value).toEqual(["unknown"]);
    expect(g.hazardBasis).toEqual([]);
  });
});
