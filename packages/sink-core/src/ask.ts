/**
 * Ask: the on-device model does exactly two things, (1) pick which shelf products the question
 * means and (2) write one short friendly sentence. Everything else (verdict, headline, reasons,
 * label quotes, emergency lines) comes from the safety core and is never rewritten by the model.
 * The sentence is dropped if it fails sentenceCheck(); the core's text is shown alone.
 */
import {
  classifyQuestion,
  containsSafetyClaim,
  resolveProducts,
  type QuestionKind,
} from "./question.js";
import type { LabelRecord } from "./record.js";
import { isUncertain, KIND_WORDS, kindsOf } from "./rules.js";
import {
  checkMix,
  exposureAnswer,
  isVirtual,
  sourceLabel,
  storageAnswer,
  type Citation,
  type ExposureAnswer,
  type MixAnswer,
  type StorageAnswer,
} from "./safety.js";
import { WORDS } from "./words.js";

export const ASK_SYSTEM = `You help someone look after the cleaning products on their shelf. The app's safety rules decide every answer; you never do.
You do exactly two things:
1. productIds: the ids of the shelf products the question is about. Match by meaning in any language ("bleek" is bleach, "WC" is toilet, "the spray for windows" is the glass cleaner). For a general question ("what can I use in the bathroom?") pick the products that fit. Pick none if no product fits. Use only ids from the list.
2. sentence: ONE short, warm sentence in English (at most 20 words) that introduces the answer, for example "Here's what the labels on those two say." or "I'm sorry, that sounds scary. Here's what the label says to do."
In the sentence NEVER: say anything is safe, fine, okay or harmless; say whether products can be mixed or used together; give advice, steps, amounts or phone numbers; say yes or no. The app adds all of that from the labels.`;

export const ASK_SCHEMA = {
  type: "object",
  properties: {
    productIds: { type: "array", items: { type: "string" } },
    sentence: { type: "string" },
  },
  required: ["productIds", "sentence"],
} as const;

/** The shelf as text: id, generic name, what it is, and plain hazard words. Never the photos. */
export function askPrompt(question: string, shelf: readonly LabelRecord[]): string {
  const lines = shelf.map((r) => {
    const kinds = [...kindsOf(r)].filter((k) => k !== "unknown").map((k) => KIND_WORDS[k]);
    const what = kinds.length > 0 ? ` (contains: ${kinds.join(", ")})` : "";
    return `- ${r.id}: ${r.name}, ${r.productType.value || "unknown type"}${what}`;
  });
  return `Shelf:\n${lines.join("\n")}\n\nQuestion: ${question}`;
}

export interface ModelPick {
  productIds: string[];
  sentence: string;
}

/** Validate the model's JSON: unknown ids are dropped; anything malformed is an empty pick. */
export function parsePick(raw: unknown, shelf: readonly LabelRecord[]): ModelPick {
  const ids = new Set(shelf.map((r) => r.id));
  if (typeof raw !== "object" || raw === null) return { productIds: [], sentence: "" };
  const o = raw as Record<string, unknown>;
  const productIds = Array.isArray(o["productIds"])
    ? [...new Set(o["productIds"].filter((x): x is string => typeof x === "string" && ids.has(x)))]
    : [];
  const sentence = typeof o["sentence"] === "string" ? o["sentence"].trim() : "";
  return { productIds, sentence };
}

const YES_START =
  /^\s*(yes|yeah|yep|sure|of course|absolutely|definitely|certainly|ja|oui|s[ií]|no problem)\b/i;
const VERDICT_WORDS = /\b(mix(ed|ing)?|combine[ds]?|together|compatible)\b/i;

/** null if the sentence may be shown; otherwise why it was blocked. */
export function sentenceCheck(sentence: string): string | null {
  if (!sentence) return "empty";
  if (sentence.length > 200) return "too long";
  if (containsSafetyClaim(sentence)) return "safety claim";
  if (YES_START.test(sentence)) return "starts with yes";
  if (/\d/.test(sentence)) return "contains numbers";
  // A sentence that talks about mixing is the model having an opinion on the verdict.
  if (VERDICT_WORDS.test(sentence)) return "talks about mixing";
  return null;
}

export interface InfoAnswer {
  kind: "info";
  headline: string;
  notes: string[];
  /** Each product named, with its signal word (as printed) or hazard words. */
  products: { id: string; name: string; summary: string }[];
  citations: Citation[];
}

export type AskSection = MixAnswer | ExposureAnswer | StorageAnswer | InfoAnswer;

export interface AskAnswer {
  question: string;
  kinds: QuestionKind[];
  /** Shelf ids used (model pick ∪ plain-code resolve); virtual ids for chemicals not on the shelf. */
  productIds: string[];
  /** Most urgent first: exposure, then mix, then storage, then info. */
  sections: AskSection[];
  /** The model's sentence when it passed the check, else null. */
  sentence: string | null;
  blocked: { sentence: string; reason: string } | null;
  /** "Instant · offline-ready" or "Answered online". */
  source: string;
}

function infoAnswer(products: readonly LabelRecord[]): InfoAnswer {
  const real = products.filter((p) => !isVirtual(p));
  const citations: Citation[] = [];
  for (const p of real) {
    const m = p.mixingWarnings.value[0];
    const st = p.storage.value[0];
    if (m) citations.push({ productId: p.id, productName: p.name, field: "mixingWarnings", ...m });
    if (st) citations.push({ productId: p.id, productName: p.name, field: "storage", ...st });
  }
  if (citations.length === 0) {
    citations.push({
      productId: null,
      productName: null,
      field: "rule",
      original: WORDS.infoNote,
      language: "en",
      english: WORDS.infoNote,
    });
  }
  return {
    kind: "info",
    headline: real.length > 0 ? WORDS.infoHeadline : WORDS.whichProducts,
    notes: [WORDS.infoNote],
    products: real.map((p) => {
      const kinds = [...kindsOf(p)].filter((k) => k !== "unknown").map((k) => KIND_WORDS[k]);
      const summary = isUncertain(p)
        ? WORDS.cantConfirm(p.name)
        : [p.signalWord.printed, kinds.length ? `contains ${kinds.join(", ")}` : null]
            .filter(Boolean)
            .join(" · ");
      return { id: p.id, name: p.name, summary };
    }),
    citations,
  };
}

/** Build the answer. `pick` is null when there is no model output (stalled, offline, invalid). */
export function composeAnswer(
  question: string,
  shelf: readonly LabelRecord[],
  pick: ModelPick | null,
  inferenceSource?: string,
): AskAnswer {
  const kinds = classifyQuestion(question);
  const resolved = resolveProducts(question, shelf);
  const byId = new Map(shelf.map((r) => [r.id, r]));
  const chosen = new Map<string, LabelRecord>();
  for (const id of pick?.productIds ?? []) {
    const r = byId.get(id);
    if (r) chosen.set(id, r);
  }
  for (const r of [...resolved.shelf, ...resolved.virtual]) chosen.set(r.id, r);
  const products = [...chosen.values()];
  const real = products.filter((p) => !isVirtual(p));
  const region = real[0]?.region ?? shelf[0]?.region ?? "other";

  const sections: AskSection[] = [];
  if (kinds.includes("exposure")) {
    if (real.length === 0) sections.push(exposureAnswer(null, question, { region }));
    for (const p of real.slice(0, 2)) sections.push(exposureAnswer(p, question));
  }
  const wantsMix = kinds.includes("mix") || kinds.includes("other");
  if (wantsMix && products.length >= 2) sections.push(checkMix(products));
  // Storage about the whole shelf unless the question itself names products (the model's pick
  // never narrows "which of these shouldn't be stored together?").
  const named = [...resolved.shelf, ...resolved.virtual];
  if (kinds.includes("storage")) sections.push(storageAnswer(named.length >= 2 ? products : shelf));
  if (sections.length === 0) {
    sections.push(
      kinds.includes("mix") && products.length < 2 ? checkMix(products) : infoAnswer(products),
    );
  } else if (kinds.includes("other")) {
    sections.push(infoAnswer(products));
  }

  let sentence: string | null = null;
  let blocked: AskAnswer["blocked"] = null;
  if (pick?.sentence) {
    const reason = sentenceCheck(pick.sentence);
    if (reason === null) sentence = pick.sentence;
    else blocked = { sentence: pick.sentence, reason };
  }
  return {
    question,
    kinds,
    productIds: products.map((p) => p.id),
    sections,
    sentence,
    blocked,
    source: sourceLabel(inferenceSource),
  };
}

/** Every string the person would see (for the automated "never safe" check), label quotes excluded. */
export function shownText(a: AskAnswer): string[] {
  const out: string[] = [a.source];
  if (a.sentence) out.push(a.sentence);
  for (const s of a.sections) {
    out.push(s.headline);
    if (s.kind === "mix") out.push(...s.reasons);
    if (s.kind === "exposure") out.push(...s.notes, ...s.emergency);
    if (s.kind === "storage") out.push(...s.notes, ...s.apart.flatMap((p) => p.reasons));
    if (s.kind === "info")
      out.push(...s.notes, ...s.products.map((p) => `${p.name}: ${p.summary}`));
  }
  return out;
}
