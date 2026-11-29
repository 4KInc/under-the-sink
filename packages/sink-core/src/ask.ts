/**
 * Ask. The on-device model only *understands* the question, as structured JSON with no free text:
 * intent, which shelf products, which chemicals not on the shelf, how someone was exposed, and the
 * person's language. Every word of the answer comes from the safety core and the quoted labels.
 * If the model's JSON is invalid or its products don't resolve, the plain-code keyword path below
 * builds the same understanding; an answer is never blocked on the model.
 */
import { nfc } from "./text.js";
import { detectLanguage, type Language } from "./language.js";
import type { AnswerLang } from "./locales.js";
import { classifyQuestion, isStorageQuestion, resolveProducts } from "./question.js";
import { SIGNAL_WORDS, type LabelRecord } from "./record.js";
import { isUncertain, KIND_WORDS, kindsOf, type Kind } from "./rules.js";
import {
  checkMix,
  cite,
  exposureAnswer,
  isVirtual,
  routesIn,
  ruleCitation,
  sourceLabel,
  storageAnswer,
  virtualProduct,
  type Citation,
  type ExposureAnswer,
  type MixAnswer,
  type Route,
  type StorageAnswer,
} from "./safety.js";
import { WORDS } from "./words.js";

export const INTENTS = ["mixing", "first_aid", "storage", "general_care", "other"] as const;
export type Intent = (typeof INTENTS)[number];
export const EXPOSURES = ["eyes", "skin", "swallowed", "inhaled", "unknown"] as const;
export type Exposure = (typeof EXPOSURES)[number];
/** Chemicals a question can name that may not be on the shelf (the dangerous-pair kinds). */
export const CHEMICALS = [
  "hypochlorite",
  "acid",
  "ammonia",
  "alcohol",
  "hydrogen_peroxide",
  "drain_cleaner",
] as const satisfies readonly Kind[];
export type Chemical = (typeof CHEMICALS)[number];

export interface Understanding {
  intent: Intent;
  /** Shelf product ids. */
  products: string[];
  /** Chemicals named in the question (bleach → hypochlorite, vinegar → acid…). */
  chemicals: Chemical[];
  exposure: Exposure;
  /** Detected by plain code from the question (detectLanguage), never by the model. */
  language: Language;
}

/** What the model returns: no language (plain code detects it), no free text. */
export type ModelUnderstanding = Omit<Understanding, "language">;

export const ASK_SYSTEM = `You read one question about the cleaning products on someone's shelf and return JSON that describes it. You never answer the question; the app answers from the labels.
Fields:
- intent: "mixing" (using two or more things together or one after another), "first_aid" (someone touched, swallowed, breathed or splashed a product, or feels unwell), "storage" (where or next to what to keep products), "general_care" (what to be careful with, what is dangerous or strongest), "other".
- products: ids from the shelf list that the question means. Match by meaning in any language ("bleek" is bleach, "WC" is toilet, "the spray for windows" is the glass cleaner). For a general question pick the products that fit. [] if none.
- chemicals: things named in the question that are one of these, whether or not they are on the shelf: hypochlorite (bleach, chlorine), acid (vinegar, descaler, lemon juice, citric acid), ammonia, alcohol (rubbing alcohol, spirits), hydrogen_peroxide, drain_cleaner. [] if none.
- exposure: for first_aid, how: "eyes", "skin", "swallowed", "inhaled"; otherwise "unknown".
Return only the JSON object.`;

/** The JSON schema for one shelf: product ids are limited to that shelf. No free-text fields. */
export function askSchema(shelf: readonly LabelRecord[]) {
  return {
    type: "object",
    properties: {
      intent: { type: "string", enum: [...INTENTS] },
      products: { type: "array", items: { type: "string", enum: shelf.map((r) => r.id) } },
      chemicals: { type: "array", items: { type: "string", enum: [...CHEMICALS] } },
      exposure: { type: "string", enum: [...EXPOSURES] },
    },
    required: ["intent", "products", "chemicals", "exposure"],
  } as const;
}

/** The shelf as text: id, generic name, what it is, and plain hazard words. Never the photos. */
export function askPrompt(question: string, shelf: readonly LabelRecord[]): string {
  const lines = shelf.map((r) => {
    const kinds = [...kindsOf(r)].filter((k) => k !== "unknown").map((k) => KIND_WORDS[k]);
    const what = kinds.length > 0 ? ` (contains: ${kinds.join(", ")})` : "";
    const a = r.appearance;
    const looks = a
      ? `; looks: ${[...a.colors, a.container.replace("_", " "), a.scent].filter(Boolean).join(", ")}`
      : "";
    return `- ${r.id}: ${r.name}, ${r.productType.value || "unknown type"}${what}${looks}`;
  });
  return `Shelf:\n${lines.join("\n")}\n\nQuestion: ${question}`;
}

const isOneOf = <T extends string>(list: readonly T[], x: unknown): x is T =>
  typeof x === "string" && (list as readonly string[]).includes(x);

export type ParseResult = { ok: true; value: ModelUnderstanding } | { ok: false; problem: string };

/**
 * Validate the model's JSON strictly. Any field missing or outside its enum → invalid. Unknown ids
 * are dropped; if the model named products and none are on the shelf → "unresolved".
 */
export function parseUnderstanding(raw: unknown, shelf: readonly LabelRecord[]): ParseResult {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return { ok: false, problem: "not an object" };
  const o = raw as Record<string, unknown>;
  const { intent, exposure, products, chemicals } = o;
  if (!isOneOf(INTENTS, intent)) return { ok: false, problem: "bad intent" };
  if (!isOneOf(EXPOSURES, exposure)) return { ok: false, problem: "bad exposure" };
  if (!Array.isArray(products) || !products.every((x) => typeof x === "string"))
    return { ok: false, problem: "bad products" };
  if (!Array.isArray(chemicals) || !chemicals.every((x) => isOneOf(CHEMICALS, x)))
    return { ok: false, problem: "bad chemicals" };
  const ids = new Set(shelf.map((r) => r.id));
  const known = [...new Set(products.filter((x) => ids.has(x)))];
  if (products.length > 0 && known.length === 0) return { ok: false, problem: "unresolved" };
  return {
    ok: true,
    value: { intent, exposure, products: known, chemicals: [...new Set(chemicals)] },
  };
}

const GENERAL_CARE =
  /(?<![\p{L}\p{N}])(careful|danger[\p{L}\p{N}_]*|hazard[\p{L}\p{N}_]*|risk[\p{L}\p{N}_]*|watch out|strongest|harshest|toxic|poisonous|opletten|letten|gevaarlijk[\p{L}\p{N}_]*|voorzichtig|sterkste|giftig|cuidado|peligros[\p{L}\p{N}_]*|t[óo]xic[\p{L}\p{N}_]*|attention|dangereu[\p{L}\p{N}_]*|vorsicht[\p{L}\p{N}_]*|gef[äa]hrlich[\p{L}\p{N}_]*|giftig[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|小心|危险|注意|気をつけ|危険|सावधान|खतरनाक/iu;

/** The plain-code understanding (the fallback, and the safety net under the model's). */
export function keywordUnderstanding(
  question: string,
  shelf: readonly LabelRecord[],
): Understanding {
  question = nfc(question);
  const kinds = classifyQuestion(question);
  const resolved = resolveProducts(question, shelf);
  const intent: Intent = kinds.includes("exposure")
    ? "first_aid"
    : kinds.includes("storage")
      ? "storage"
      : GENERAL_CARE.test(question)
        ? "general_care"
        : kinds.includes("mix")
          ? "mixing"
          : "other";
  const chemicals = resolved.virtual
    .map((v) => v.id.slice("virtual:".length))
    .filter((k): k is Chemical => isOneOf(CHEMICALS, k));
  return {
    intent,
    products: resolved.shelf.map((r) => r.id),
    chemicals,
    exposure: routesIn(question)[0] ?? "unknown",
    language: detectLanguage(question),
  };
}

export interface InfoAnswer {
  kind: "info";
  headline: string;
  notes: string[];
  /** Each product named, with its signal word (as printed) or hazard words. */
  products: { id: string; name: string; summary: string }[];
  citations: Citation[];
}

export interface CareAnswer {
  kind: "care";
  headline: string;
  /** Pairs on the shelf that must never be used together. */
  dangerousPairs: {
    a: string;
    b: string;
    names: [string, string];
    reasons: string[];
    /** The label line it rests on (printed warning or ingredients), or the rule. */
    quote: Citation;
  }[];
  /** Products whose label prints DANGER or WARNING (as printed, e.g. "Gevaar"). */
  signalProducts: {
    id: string;
    name: string;
    signal: string;
    printed: string;
    /** First hazard statement, else first mixing warning (null if neither is printed). */
    quote: Citation | null;
  }[];
  notes: string[];
  citations: Citation[];
}

/** First aid with no product named: emergency line first, then these products as tap chips. */
export interface ChooseProduct {
  kind: "choose";
  headline: string;
  choices: { id: string; name: string }[];
}

export type AskSection =
  ExposureAnswer | MixAnswer | StorageAnswer | CareAnswer | InfoAnswer | ChooseProduct;

export interface AskAnswer {
  question: string;
  /** What the answer was built from, and who understood the question. */
  understanding: Understanding;
  understoodBy: "model" | "keywords";
  /** Shelf ids used; virtual ids ("virtual:acid") for chemicals not on the shelf. */
  productIds: string[];
  /** Most urgent first. */
  sections: AskSection[];
  /** "Instant · offline-ready" or "Answered online". */
  source: string;
  /** The language the answer's words are in (set by localizeAnswer; English when absent). */
  lang?: AnswerLang;
}

function infoAnswer(products: readonly LabelRecord[]): InfoAnswer {
  const real = products.filter((p) => !isVirtual(p));
  const citations: Citation[] = [];
  for (const p of real) {
    const m = p.mixingWarnings.value[0];
    const st = p.storage.value[0];
    if (m) citations.push(cite(p, "mixingWarnings", m));
    if (st) citations.push(cite(p, "storage", st));
  }
  if (citations.length === 0) citations.push(ruleCitation(WORDS.infoNote));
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

const STRONG_SIGNALS: readonly string[] = SIGNAL_WORDS.filter((w) => w !== "CAUTION");

/** "What should I be careful with?": the shelf's dangerous pairs and DANGER/WARNING labels, quoted. */
export function careAnswer(products: readonly LabelRecord[]): CareAnswer {
  const real = products.filter((p) => !isVirtual(p));
  const citations: Citation[] = [];
  const dangerousPairs: CareAnswer["dangerousPairs"] = [];
  for (let i = 0; i < real.length; i++) {
    for (let j = i + 1; j < real.length; j++) {
      const a = real[i] as LabelRecord;
      const b = real[j] as LabelRecord;
      const m = checkMix([a, b]);
      if (m.verdict !== "dont_use_together") continue;
      const printed = m.citations.find(
        (c) => c.field === "mixingWarnings" || c.field === "hStatements",
      );
      const quote = printed ?? m.citations.find((c) => c.field !== "rule") ?? m.citations[0];
      const q = quote ?? ruleCitation(m.reasons[0] ?? WORDS.dontUseTogether);
      dangerousPairs.push({
        a: a.id,
        b: b.id,
        names: [a.name, b.name],
        reasons: m.reasons,
        quote: q,
      });
      citations.push(q);
    }
  }
  const signalProducts: CareAnswer["signalProducts"] = [];
  for (const p of real) {
    const v = p.signalWord.value;
    if (!v || !STRONG_SIGNALS.includes(v)) continue;
    const h = p.hStatements.value[0];
    const mw = p.mixingWarnings.value[0];
    const quote = h ? cite(p, "hStatements", h) : mw ? cite(p, "mixingWarnings", mw) : null;
    signalProducts.push({
      id: p.id,
      name: p.name,
      signal: v,
      printed: p.signalWord.printed ?? v,
      quote,
    });
    if (quote) citations.push(quote);
  }
  const notes: string[] = [];
  if (dangerousPairs.length === 0 && signalProducts.length === 0)
    notes.push(WORDS.careNothingPrinted);
  for (const p of real) if (isUncertain(p)) notes.push(WORDS.cantConfirm(p.name));
  const seen = new Set<string>();
  const uniq = citations.filter((c) => {
    const k = `${c.productId}|${c.field}|${c.original}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  return {
    kind: "care",
    headline: WORDS.careHeadline,
    dangerousPairs,
    signalProducts,
    notes,
    citations: uniq.length > 0 ? uniq : [ruleCitation(WORDS.careNothingPrinted)],
  };
}

/** Real questions name one or two chemicals; more than this from the model is ignored. */
export const MAX_MODEL_CHEMICALS = 2;

/**
 * Multilingual labels print the same warning in several languages. Keep one line per meaning
 * (same product, field and English), preferring the question's language, then the product's own
 * label language ("Niet vermengen…" for a Dutch question, not the French copy).
 */
export function preferLanguage(
  list: readonly Citation[],
  lang: Language,
  shelf: readonly LabelRecord[],
): Citation[] {
  const own = new Map(shelf.map((r) => [r.id, r.language]));
  const COMMON = new Set([
    "not",
    "with",
    "mix",
    "use",
    "used",
    "other",
    "any",
    "products",
    "product",
    "and",
    "the",
    "may",
    "can",
    "this",
    "into",
    "from",
    "for",
    "you",
    "your",
    "are",
    "together",
    "never",
    "avoid",
  ]);
  const words = (t: string) =>
    new Set(
      t
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length > 2 && !COMMON.has(w))
        .map((w) => w.replace(/(es|s|d)$/, "")),
    );
  const norm = (t: string) => [...words(t)].join(" ");
  // The same printed line in another language, translated a little differently ("May release…" /
  // "Dangerous gases may…"). In the same language only exact repeats merge; "acids" vs "ammonia"
  // share no content words, so different warnings stay apart.
  const same = (a: Citation, b: Citation) => {
    if (a.productId !== b.productId || a.field !== b.field) return false;
    if (a.language === b.language) return norm(a.original) === norm(b.original);
    const x = words(a.english);
    const y = words(b.english);
    const shared = [...x].filter((w) => y.has(w)).length;
    return shared / Math.max(1, new Set([...x, ...y]).size) >= 0.6;
  };
  const rank = (c: Citation) =>
    c.language.startsWith(lang) ? 0 : c.productId && c.language === own.get(c.productId) ? 1 : 2;
  const groups: Citation[] = [];
  for (const c of list) {
    const i = groups.findIndex((g) => same(g, c));
    if (i < 0) groups.push(c);
    else if (rank(c) < rank(groups[i] as Citation)) groups[i] = c;
  }
  return groups;
}

function localize(s: AskSection, lang: Language, shelf: readonly LabelRecord[]): AskSection {
  const pick = (l: readonly Citation[]) => preferLanguage(l, lang, shelf);
  switch (s.kind) {
    case "exposure":
      return { ...s, firstAid: pick(s.firstAid), citations: pick(s.citations) };
    case "care": {
      const one = (c: Citation) => pick([c])[0] as Citation;
      return {
        ...s,
        citations: pick(s.citations),
        dangerousPairs: s.dangerousPairs.map((p) => ({ ...p, quote: one(p.quote) })),
      };
    }
    case "choose":
      return s;
    default:
      return { ...s, citations: pick(s.citations) };
  }
}

const routeOf = (e: Exposure): Route[] => (e === "unknown" ? [] : [e]);

/**
 * Build the answer from an understanding (the model's, or null → keywords). The keyword path is
 * also a safety net under the model's: first aid is always added when the words say exposure, and
 * the mixing check runs over the model's products ∪ the named ones (over-including only adds
 * "don't").
 */
export function composeAnswer(
  question: string,
  shelf: readonly LabelRecord[],
  modelOut: ModelUnderstanding | null,
  inferenceSource?: string,
  /** Shelf ids the person selected before asking. They settle a name the words can't. */
  selected: readonly string[] = [],
): AskAnswer {
  question = nfc(question);
  // Defence in depth: the model's output is checked here too, not only by callers. Anything
  // outside the schema (an unknown intent, chemical or exposure; products not on this shelf) and
  // the answer comes from plain code alone, exactly as when the model's JSON is invalid.
  if (modelOut !== null) {
    const checked = parseUnderstanding(modelOut, shelf);
    modelOut = checked.ok ? checked.value : null;
  }
  const words = keywordUnderstanding(question, shelf);
  // Plain code decides the language, and storage when the question plainly says "store".
  const model: Understanding | null = modelOut
    ? {
        ...modelOut,
        language: words.language,
        intent: isStorageQuestion(question)
          ? "storage"
          : // A plain question about a product the words name ("What is the orange dish soap good
            // for?") is about that product: the model's shelf-wide readings don't widen it.
            words.intent === "other" &&
              words.products.length > 0 &&
              (modelOut.intent === "general_care" || modelOut.intent === "storage")
            ? "other"
            : modelOut.intent,
      }
    : null;
  const u = model ?? words;
  const byId = new Map(shelf.map((r) => [r.id, r]));
  const recs = (ids: readonly string[]) =>
    ids.map((id) => byId.get(id)).filter((r): r is LabelRecord => r !== undefined);
  // Products the person selected settle a name the words can't tell apart ("the hand soap" with
  // two on the shelf): the group's other candidates drop out. A selection never adds a product, and
  // a group with nothing selected is left as it is (every candidate checked).
  const sel = new Set(selected);
  const allTies = resolveProducts(question, shelf).ambiguous;
  const notMeant = new Set(
    allTies
      .filter((g) => g.some((r) => sel.has(r.id)))
      .flat()
      .filter((r) => !sel.has(r.id))
      .map((r) => r.id),
  );
  const meant = (rs: LabelRecord[]) => rs.filter((r) => !notMeant.has(r.id));
  const named = meant(recs(words.products));
  const modelPicked = meant(recs(model?.products ?? []));

  // Chemicals named but not among the chosen products' kinds join as virtual products.
  const withVirtual = (real: LabelRecord[], chems: readonly Chemical[]) => {
    const have = new Set(real.flatMap((r) => [...kindsOf(r)]));
    const v = [...new Set(chems)]
      .filter((k) => !have.has(k))
      .map((k) => virtualProduct(k, KIND_WORDS[k]));
    return [...real, ...v];
  };
  const union = [...new Map([...modelPicked, ...named].map((r) => [r.id, r])).values()];
  // The person's own words win: two or more products named → exactly those are checked; the
  // model's pick only fills in when fewer are named ("the spray for the windows and the bleach").
  // Two "disinfecting wipes" the words can't tell apart are one thing the person named, not two.
  const ties = allTies.map((g) => meant(g)).filter((g) => g.length > 1);
  // A chemical the words name ("rubbing alcohol") is a thing named too.
  const refs = named.length - ties.reduce((n, g) => n + g.length - 1, 0) + words.chemicals.length;
  const mixBase = refs >= 2 ? named : union;
  // Chemicals from the model count only when they are needed to make a pair (fewer than two real
  // products found: e.g. a language the keywords don't know) and it didn't dump the whole list.
  // Otherwise a made-up chemical would add a "don't" or "can't confirm" to two dish soaps. The
  // chemicals the words name always count.
  const modelChems =
    mixBase.length < 2 && (model?.chemicals.length ?? 0) <= MAX_MODEL_CHEMICALS
      ? (model?.chemicals ?? [])
      : [];
  const mixProducts = withVirtual(mixBase, [...modelChems, ...words.chemicals]);
  const region = union[0]?.region ?? shelf[0]?.region ?? "other";

  const sections: AskSection[] = [];
  let used: LabelRecord[] = [];

  // First aid: only the products the person actually named (their words, in any language the
  // keywords know). If they named none, the model's pick is only a guess: show the emergency line
  // first, then "Which product was it?" with the model's guesses as the first chips.
  if (u.intent === "first_aid" || words.intent === "first_aid") {
    const both = modelPicked.filter((r) => named.includes(r));
    const who = both.length > 0 ? both : named;
    const exposure = u.exposure !== "unknown" ? u.exposure : words.exposure;
    if (who.length === 0) {
      sections.push(exposureAnswer(null, question, { region, routes: routeOf(exposure) }));
      const order = [...modelPicked, ...shelf.filter((r) => !modelPicked.includes(r))];
      sections.push({
        kind: "choose",
        headline: WORDS.whichProductWasIt,
        choices: order.map((r) => ({ id: r.id, name: r.name })),
      });
    }
    for (const p of who) sections.push(exposureAnswer(p, question, { routes: routeOf(exposure) }));
    used = who;
  }

  // The model's "mixing" needs either mixing words or two things to check: "How much dish soap
  // should I use?" is about one product, not a pair.
  const modelMix = u.intent === "mixing" && (words.intent !== "other" || mixProducts.length >= 2);
  if (modelMix || (words.intent === "mixing" && mixProducts.length >= 2)) {
    sections.push(checkMix(mixProducts));
    used = mixProducts;
  }

  if (u.intent === "storage") {
    // The whole shelf unless the question itself names two or more products.
    const scope = named.length >= 2 ? union : shelf;
    sections.push(storageAnswer(scope));
    used = [...scope];
  }

  if (u.intent === "general_care") {
    const scope = named.length >= 2 ? union : shelf;
    sections.push(careAnswer(scope));
    used = [...scope];
  }

  // Not a safety question, and the words can't tell two products apart ("the dish soap" with two
  // on the shelf, no colour that settles it): ask which one instead of answering about both.
  // Safety answers above cover every candidate, which only ever adds caution.
  // The model sometimes calls "How much dish soap…?" general care; plain code sees no safety words.
  const plainQuestion =
    words.intent === "other" && u.intent !== "mixing" && u.intent !== "first_aid";
  if (plainQuestion && ties.length > 0) {
    const unsure = ties;
    sections.length = 0;
    const group = unsure.flat();
    sections.push({
      kind: "choose",
      headline: WORDS.whichOne,
      choices: group.map((r) => ({ id: r.id, name: r.name })),
    });
    used = group;
  }

  if (sections.length === 0) {
    // Not a safety question and the words named it: answer about exactly that, never the model's
    // extra picks ("the orange dish soap" is not also the other dish soap).
    const about = plainQuestion && named.length > 0 ? named : union;
    sections.push(infoAnswer(about));
    // A vague question over several products still warns about any dangerous pair among them.
    const care = about.length >= 2 ? careAnswer(about) : null;
    if (care && care.dangerousPairs.length > 0) sections.push(care);
    used = about;
  }

  return {
    question,
    understanding: u,
    understoodBy: model ? "model" : "keywords",
    productIds: used.map((p) => p.id),
    sections: sections.map((sec) => localize(sec, u.language, shelf)),
    source: sourceLabel(inferenceSource),
  };
}

/** Every string the person would see (for the automated "never safe" check), label quotes excluded. */
export function shownText(a: AskAnswer): string[] {
  const out: string[] = [a.source];
  for (const s of a.sections) {
    out.push(s.headline);
    if (s.kind === "mix") out.push(...s.reasons);
    if (s.kind === "exposure") out.push(...s.notes, ...s.emergency);
    if (s.kind === "storage") out.push(...s.notes, ...s.apart.flatMap((p) => p.reasons));
    if (s.kind === "care")
      out.push(
        ...s.notes,
        ...s.dangerousPairs.flatMap((p) => [p.names.join(" + "), ...p.reasons]),
        ...s.signalProducts.map((p) => `${p.name}: ${p.printed}`),
      );
    if (s.kind === "info")
      out.push(...s.notes, ...s.products.map((p) => `${p.name}: ${p.summary}`));
    if (s.kind === "choose") out.push(...s.choices.map((c) => c.name));
  }
  return out;
}
