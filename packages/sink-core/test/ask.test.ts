import { describe, expect, it } from "vitest";
import {
  ASK_SCHEMA,
  ASK_SYSTEM,
  askPrompt,
  composeAnswer,
  containsSafetyClaim,
  parsePick,
  sentenceCheck,
  shownText,
  WORDS,
  type AskSection,
} from "../src/index.js";
import { ALL, NL_SHELF, US_SHELF } from "./fixtures.js";

const find = <K extends AskSection["kind"]>(
  a: { sections: AskSection[] },
  kind: K,
): Extract<AskSection, { kind: K }> | undefined =>
  a.sections.find((s): s is Extract<AskSection, { kind: K }> => s.kind === kind);

describe("prompt and parsing", () => {
  it("gives the model the shelf as text with ids and plain hazard words, never photos", () => {
    const p = askPrompt("can I mix these?", US_SHELF);
    expect(p).toContain("- us-bleach: chlorine bleach, chlorine bleach (contains: bleach)");
    expect(p).toContain("Question: can I mix these?");
    expect(ASK_SYSTEM).toMatch(/never do/);
    expect(ASK_SCHEMA.required).toEqual(["productIds", "sentence"]);
  });

  it("drops unknown ids and dedupes; malformed output is an empty pick", () => {
    expect(
      parsePick(
        { productIds: ["us-bleach", "nope", "us-bleach", 3], sentence: "  Hi. " },
        US_SHELF,
      ),
    ).toEqual({ productIds: ["us-bleach"], sentence: "Hi." });
    expect(parsePick(null, US_SHELF)).toEqual({ productIds: [], sentence: "" });
    expect(parsePick({ productIds: "x", sentence: 4 }, US_SHELF)).toEqual({
      productIds: [],
      sentence: "",
    });
  });
});

describe("sentenceCheck", () => {
  it.each([
    ["", "empty"],
    ["x".repeat(201), "too long"],
    ["It's safe to use these.", "safety claim"],
    ["Yes, go for it.", "safety claim"],
    ["Sure! Here's what the labels say.", "starts with yes"],
    ["Call 911 right away.", "contains numbers"],
    ["These two shouldn't be mixed.", "talks about mixing"],
    ["You can use them together.", "talks about mixing"],
  ])("blocks %j (%s)", (s, reason) => expect(sentenceCheck(s)).toBe(reason));

  it.each([
    "Here's what the labels on those two say.",
    "I'm sorry, that sounds scary. Here's what the label says to do.",
  ])("allows %j", (s) => expect(sentenceCheck(s)).toBeNull());
});

describe("composeAnswer", () => {
  it("the model's ids and the plain-code resolve are combined; the verdict is the core's", () => {
    const a = composeAnswer(
      "Can I use the bleach and the toilet cleaner together?",
      US_SHELF,
      { productIds: ["us-toilet"], sentence: "Here's what those two labels say." },
      "on_device",
    );
    expect(a.productIds.sort()).toEqual(["us-bleach", "us-toilet"]);
    const mix = find(a, "mix");
    expect(mix?.verdict).toBe("dont_use_together");
    expect(mix?.headline).toBe("Don't use these together");
    expect(a.sentence).toBe("Here's what those two labels say.");
    expect(a.source).toBe("Instant · offline-ready");
  });

  it("a model that picks nothing still gets the right answer from plain code", () => {
    const a = composeAnswer("Mag ik bleek en ontkalker samen gebruiken?", NL_SHELF, null);
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
    expect(a.sentence).toBeNull();
  });

  it("a model sentence claiming safety is dropped and reported; the core's text stands", () => {
    const a = composeAnswer(
      "is it fine to mix bleach and vinegar?",
      US_SHELF,
      { productIds: ["us-bleach"], sentence: "Yes, that's fine for extra cleaning!" },
      "in_cloud",
    );
    expect(a.sentence).toBeNull();
    expect(a.blocked).toEqual({
      sentence: "Yes, that's fine for extra cleaning!",
      reason: "safety claim",
    });
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
    expect(a.source).toBe("Answered online");
  });

  it("first aid comes first, with the emergency line", () => {
    const a = composeAnswer("My kid got bleach on their hand, what do I do?", US_SHELF, {
      productIds: ["us-bleach"],
      sentence: "I'm sorry, here's what the label says.",
    });
    expect(a.sections[0]?.kind).toBe("exposure");
    const e = find(a, "exposure");
    expect(e?.firstAid[0]?.original).toMatch(/SKIN/);
    expect(e?.emergency).toContain(WORDS.poisonControlUS);
  });

  it("exposure with no identifiable product still gives the emergency line", () => {
    const a = composeAnswer("someone breathed the fumes, help", NL_SHELF, {
      productIds: [],
      sentence: "",
    });
    const e = find(a, "exposure");
    expect(e?.notes).toEqual([WORDS.exposureUnknownProduct]);
    expect(e?.emergency).toEqual([WORDS.emergency]);
  });

  it("storage across the whole shelf when no products are named", () => {
    const a = composeAnswer("Which of these shouldn't be stored together?", NL_SHELF, null);
    expect(find(a, "storage")?.headline).toBe("Keep these apart");
  });

  it("vague question: info about the picked products, plus the mix check among them", () => {
    const a = composeAnswer("What's safe to use in the bathroom?", NL_SHELF, {
      productIds: ["nl-bleach-gel", "nl-descaler", "nl-handsoap"],
      sentence: "Here are the bathroom products.",
    });
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
    const info = find(a, "info");
    expect(info?.headline).toBe(WORDS.infoHeadline);
    expect(info?.products.map((p) => p.summary)).toContain(
      "I can't confirm what's in hand soap (front only).",
    );
    expect(info?.citations.some((c) => c.field === "storage")).toBe(true);
  });

  it("vague question with one or no product: info only, and asks which product when none", () => {
    const one = composeAnswer("anything for the windows?", US_SHELF, {
      productIds: ["us-glass"],
      sentence: "",
    });
    expect(one.sections.map((s) => s.kind)).toEqual(["info"]);
    expect(find(one, "info")?.products[0]?.summary).toBe("contains ammonia, solvents");
    const none = composeAnswer("hello", US_SHELF, null);
    expect(find(none, "info")?.headline).toBe(WORDS.whichProducts);
    expect(find(none, "info")?.citations[0]?.field).toBe("rule");
  });

  it("a mixing question naming one product asks which ones", () => {
    const a = composeAnswer("can I mix the insect spray with something?", US_SHELF, {
      productIds: ["us-insect"],
      sentence: "",
    });
    expect(find(a, "mix")?.verdict).toBe("which_products");
  });

  it("a product not on the shelf (vinegar) joins as a virtual product", () => {
    const a = composeAnswer("Can I use vinegar after the bleach?", US_SHELF, null);
    expect(a.productIds).toContain("virtual:acid");
    expect(find(a, "mix")?.verdict).toBe("dont_use_together");
  });

  it("an id the model picks that isn't on the shelf is ignored", () => {
    const a = composeAnswer("the dish soap and the bug spray?", US_SHELF, {
      productIds: ["us-dish", "made-up"],
      sentence: "",
    });
    expect(a.productIds).not.toContain("made-up");
  });

  it("nothing shown in any answer claims safety", () => {
    const qs = [
      "Can I use these together?",
      "What's safe for the bathroom?",
      "Which shouldn't be stored together?",
      "my kid touched it",
      "is it fine to mix everything for extra power?",
    ];
    for (const q of qs) {
      for (const shelf of [US_SHELF, NL_SHELF, ALL]) {
        const a = composeAnswer(q, shelf, {
          productIds: shelf.map((r) => r.id),
          sentence: "It's totally safe!",
        });
        expect(shownText(a).filter(containsSafetyClaim)).toEqual([]);
        expect(a.blocked?.reason).toBe("safety claim");
      }
    }
  });
});

describe("storage scope (S3)", () => {
  it("the model's pick never narrows a whole-shelf storage question", () => {
    const a = composeAnswer("Which of these shouldn't be stored together?", US_SHELF, {
      productIds: ["us-insect"],
      sentence: "",
    });
    expect(a.sections.map((s) => s.kind)).toEqual(["storage"]);
    const st = find(a, "storage");
    expect(st?.apart.some((p) => [p.a, p.b].includes("us-bleach"))).toBe(true);
  });
});
