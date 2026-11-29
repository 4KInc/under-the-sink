/**
 * The deterministic safety layer. It decides every verdict; the model only phrases and routes.
 *
 * Mixing (two or more products), strongest first:
 *   dont_use_together  a dangerous pair from hazard classes, or a printed warning naming the other
 *                      product's type ("Never use with chlorine bleach")
 *   cant_confirm       a product's class is unknown or low confidence
 *   label_says_dont    a label prints a mixing warning ("Do not mix with other chemicals")
 *   no_printed_danger  nothing printed, and still: cleaners shouldn't be mixed
 * There is no "safe" verdict. Every printed mixing warning of every product in the question is
 * quoted. Rules only ever add a "don't"; nothing removes one.
 */
import { nfc } from "./text.js";
import { detectLanguage } from "./language.js";
import type { LabelRecord, PrintedLine } from "./record.js";
import {
  isUncertain,
  KIND_WORDS,
  kindsOf,
  matchPairRules,
  namedKinds,
  namesProductType,
  type Kind,
} from "./rules.js";
import { WORDS } from "./words.js";

export type CitedField =
  | "mixingWarnings"
  | "hStatements"
  | "activeIngredients"
  | "firstAid"
  | "storage"
  | "productType"
  | "rule";

/** One line the answer relied on: a printed label line, or a general rule when no label applies. */
export interface Citation {
  productId: string | null;
  productName: string | null;
  field: CitedField;
  /** Exactly as printed (or the rule text for field "rule"). */
  original: string;
  language: string;
  english: string;
}

export type MixVerdict =
  "dont_use_together" | "cant_confirm" | "label_says_dont" | "no_printed_danger";

const RANK: Readonly<Record<MixVerdict, number>> = {
  no_printed_danger: 0,
  label_says_dont: 1,
  cant_confirm: 2,
  dont_use_together: 3,
};

export interface PairFinding {
  a: string;
  b: string;
  verdict: MixVerdict;
  /** Plain lines, most serious first. */
  reasons: string[];
  /** Ids of the dangerous-pair rules that fired. */
  rules: string[];
}

export interface MixAnswer {
  kind: "mix";
  verdict: MixVerdict | "which_products";
  headline: string;
  reasons: string[];
  citations: Citation[];
  pairs: PairFinding[];
}

/** A product named in a question but not on the shelf ("vinegar"): a kind, no label. */
export function virtualProduct(kind: Kind, word: string): LabelRecord {
  const none = { value: [], confidence: 1 };
  return {
    id: `virtual:${kind}`,
    name: word,
    productType: { value: word, confidence: 1 },
    activeIngredients: none,
    hazardClasses: { value: kind === "drain_cleaner" ? ["unknown"] : [kind], confidence: 1 },
    isDrainCleaner: { value: kind === "drain_cleaner", confidence: 1 },
    signalWord: { value: null, printed: null, confidence: 1 },
    pictograms: none,
    hStatements: none,
    mixingWarnings: none,
    firstAid: none,
    storage: none,
    language: "en",
    region: "other",
  };
}

export const isVirtual = (r: LabelRecord) => r.id.startsWith("virtual:");

export function cite(r: LabelRecord, field: CitedField, line: PrintedLine): Citation {
  return { productId: r.id, productName: r.name, field, ...line };
}

export function ruleCitation(text: string): Citation {
  return {
    productId: null,
    productName: null,
    field: "rule",
    original: text,
    language: "en",
    english: text,
  };
}

/** What the class came from: the printed ingredients, else the product type. */
function basisCitation(r: LabelRecord): Citation | null {
  if (isVirtual(r)) return null;
  if (r.activeIngredients.value.length > 0) {
    const list = r.activeIngredients.value.join(", ");
    return cite(r, "activeIngredients", { original: list, language: r.language, english: list });
  }
  const t = r.productType.value || r.name;
  return cite(r, "productType", { original: t, language: "en", english: t });
}

/** Lines that talk about mixing: mixing warnings plus EU statements such as EUH206/EUH031. */
function mixingLines(r: LabelRecord): { field: CitedField; line: PrintedLine }[] {
  const hs = r.hStatements.value.filter(
    (h) =>
      /^EUH(206|031|032|029)$/.test(h.code) || namedKinds(`${h.original} ${h.english}`).size > 0,
  );
  return [
    ...r.mixingWarnings.value.map((line) => ({ field: "mixingWarnings" as const, line })),
    ...hs.map(({ original, language, english }) => ({
      field: "hStatements" as const,
      line: { original, language, english },
    })),
  ];
}

function dedupe(cs: Citation[]): Citation[] {
  const seen = new Set<string>();
  return cs.filter((c) => {
    const k = `${c.productId}|${c.field}|${c.original}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

interface PairResult extends PairFinding {
  citations: Citation[];
}

function checkPair(a: LabelRecord, b: LabelRecord): PairResult {
  const reasons: string[] = [];
  const citations: Citation[] = [];
  const rules = matchPairRules(a, b);
  for (const r of rules) reasons.push(r.reason);

  // Printed warnings that name the other product's kind or type.
  let printedNamed = false;
  for (const [x, y] of [
    [a, b],
    [b, a],
  ] as const) {
    const yKinds = kindsOf(y);
    for (const { field, line } of mixingLines(x)) {
      const text = `${line.original} ${line.english}`;
      const hit = [...namedKinds(text)].find((k) => yKinds.has(k));
      if (hit || namesProductType(text, y)) {
        printedNamed = true;
        const what = hit ? KIND_WORDS[hit] : y.name;
        reasons.push(`The ${x.name} label says not to use it with ${what}.`);
        citations.push(cite(x, field, line));
      }
    }
  }

  // Every printed mixing line of both products is quoted, whatever the verdict.
  for (const x of [a, b])
    for (const { field, line } of mixingLines(x)) citations.push(cite(x, field, line));

  let verdict: MixVerdict;
  if (rules.length > 0 || printedNamed) {
    verdict = "dont_use_together";
    for (const x of [a, b]) {
      const basis = basisCitation(x);
      if (basis && rules.length > 0) citations.push(basis);
    }
  } else if (isUncertain(a) || isUncertain(b)) {
    verdict = "cant_confirm";
    for (const x of [a, b].filter(isUncertain)) reasons.push(WORDS.cantConfirm(x.name));
    for (const x of [a, b]) {
      const basis = basisCitation(x);
      if (basis) citations.push(basis);
    }
  } else if (mixingLines(a).length + mixingLines(b).length > 0) {
    verdict = "label_says_dont";
    for (const x of [a, b])
      if (mixingLines(x).length > 0) reasons.push(WORDS.labelSaysDontMix(x.name));
  } else {
    verdict = "no_printed_danger";
    reasons.push(WORDS.oneThenOther);
    for (const x of [a, b]) {
      const basis = basisCitation(x);
      if (basis) citations.push(basis);
    }
  }

  // A pair of two virtual products (no labels at all) cites the rule itself.
  if (citations.length === 0) {
    citations.push(ruleCitation(reasons[0] ?? WORDS.noPrintedDanger));
  }
  return { a: a.id, b: b.id, verdict, reasons, rules: rules.map((r) => r.id), citations };
}

const HEADLINE: Readonly<Record<MixVerdict, string>> = {
  dont_use_together: WORDS.dontUseTogether,
  cant_confirm: WORDS.dontMix,
  label_says_dont: WORDS.dontMix,
  no_printed_danger: WORDS.noPrintedDanger,
};

/** Can these be used together? Two or more products; every pair is checked. */
export function checkMix(products: readonly LabelRecord[]): MixAnswer {
  const uniq = [...new Map(products.map((p) => [p.id, p])).values()];
  if (uniq.length < 2) {
    return {
      kind: "mix",
      verdict: "which_products",
      headline: WORDS.whichProducts,
      reasons: [WORDS.nameTwo],
      citations: [],
      pairs: [],
    };
  }
  const results: PairResult[] = [];
  for (let i = 0; i < uniq.length; i++) {
    for (let j = i + 1; j < uniq.length; j++) {
      results.push(checkPair(uniq[i] as LabelRecord, uniq[j] as LabelRecord));
    }
  }
  results.sort((x, y) => RANK[y.verdict] - RANK[x.verdict]);
  const worst = (results[0] as PairResult).verdict;
  const named = (id: string) => uniq.find((p) => p.id === id)?.name ?? id;
  const many = uniq.length > 2;
  const reasons = [
    ...new Set(
      results
        .filter((r) => r.verdict === worst)
        .flatMap((r) => r.reasons.map((s) => (many ? `${named(r.a)} + ${named(r.b)}: ${s}` : s))),
    ),
  ];
  return {
    kind: "mix",
    verdict: worst,
    headline: HEADLINE[worst],
    reasons,
    citations: dedupe(results.flatMap((r) => r.citations)),
    pairs: results.map((r) => ({
      a: r.a,
      b: r.b,
      verdict: r.verdict,
      reasons: r.reasons,
      rules: r.rules,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Exposure: "My kid touched this — what do I do?"

export type Route = "eyes" | "skin" | "swallowed" | "inhaled";

/** Latin words as whole words (Unicode-aware); Chinese, Japanese and Hindi as written. */
const routeWords = (latin: string, other: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${latin})(?![\\p{L}\\p{N}])|${other}`, "iu");

const ROUTE_WORDS: Readonly<Record<Route, RegExp>> = {
  eyes: routeWords("eyes?|ogen|oog|yeux|œil|oeil|augen?|ojos?", "眼睛|眼里|目に|目を|आँख|आंख"),
  skin: routeWords(
    "skin|touch\\p{L}*|hands?|huid|aangeraakt|handen|peau|mains|haut|h[äa]nde?|piel|(?<!(?:de|para) )manos?|toc[óo]|tocad[oa]|angefasst|ber[üu]hrt",
    "皮肤|手上|碰到|皮膚|肌|手に|触っ|त्वचा|हाथ|छू",
  ),
  swallowed: routeWords(
    "swallow\\p{L}*|drank|drink\\p{L}*|ate|eaten|mouth|ingest\\p{L}*|inslik\\p{L}*|ingeslikt|gedronken|mond|verschluck\\p{L}*|getrunken|geschluckt|mund|bouche|aval\\p{L}*|a bu|boca|trag\\p{L}*|beb[ií]\\p{L}*|ingiri\\p{L}*|ing[ée]r\\p{L}*",
    "吞|喝了|吃了|嘴|飲み込|飲んだ|口に|निगल|पी लिया|मुँह",
  ),
  inhaled: routeWords(
    "inhal\\p{L}*|breath\\p{L}*|fumes?|smell\\p{L}*|inadem\\p{L}*|ingeademd|einatm\\p{L}*|eingeatmet|d[äa]mpfe|respir\\p{L}*|vapor(es)?|vapeurs?|humos?",
    "吸入|闻到|吸い込|吸った|साँस|सांस",
  ),
};

export function routesIn(text: string): Route[] {
  text = nfc(text);
  return (Object.keys(ROUTE_WORDS) as Route[]).filter((r) => ROUTE_WORDS[r].test(text));
}

export interface ExposureAnswer {
  kind: "exposure";
  headline: string;
  /** Printed first-aid lines, the ones matching the question's route first. */
  firstAid: Citation[];
  /** Notes such as "couldn't find first-aid text". */
  notes: string[];
  /** Always present: the emergency line, plus US Poison Control for US labels. */
  emergency: string[];
  /** Where the label is from ("other" if unknown). The app shows 112 first for EU labels. */
  region: "US" | "EU" | "other";
  citations: Citation[];
}

export function exposureAnswer(
  product: LabelRecord | null,
  question = "",
  opts: { region?: "US" | "EU" | "other"; routes?: readonly Route[] } = {},
): ExposureAnswer {
  question = nfc(question);
  const emergency: string[] = [WORDS.emergency];
  const region = product && !isVirtual(product) ? product.region : (opts.region ?? "other");
  if (region === "US" || opts.region === "US") emergency.push(WORDS.poisonControlUS);

  if (!product || isVirtual(product)) {
    return {
      kind: "exposure",
      headline: WORDS.exposureHeadline,
      firstAid: [],
      notes: [WORDS.exposureUnknownProduct],
      emergency,
      region,
      citations: [ruleCitation(WORDS.emergency)],
    };
  }

  // Only the printed lines for how it happened (eyes, skin…); all lines if the route is unknown or
  // no line matches it (with a note), never none when the label has some.
  const routes = opts.routes ?? routesIn(question);
  const matches = (l: PrintedLine) =>
    routes.some((r) => ROUTE_WORDS[r].test(`${l.original} ${l.english}`));
  // Multilingual labels print the same first aid several times: one line per English meaning,
  // kept in the question's language if printed, else English, else the first printed.
  const norm = (t: string) =>
    t
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const seen = new Set<string>();
  const lang = detectLanguage(question);
  const rank = (l: PrintedLine) =>
    l.language.startsWith(lang) ? 0 : l.language.startsWith("en") ? 1 : 2;
  const all = [...product.firstAid.value]
    .sort((a, b) => rank(a) - rank(b))
    .filter((l) => {
      const k = norm(l.english);
      return seen.has(k) ? false : (seen.add(k), true);
    });
  const matching = routes.length > 0 ? all.filter(matches) : all;
  const firstAid = (matching.length > 0 ? matching : all).map((l) => cite(product, "firstAid", l));
  const notes: string[] = [];
  if (firstAid.length === 0) notes.push(WORDS.noFirstAidPrinted);
  else if (matching.length === 0) notes.push(WORDS.firstAidNoRouteMatch);
  else if (product.firstAid.confidence < 0.7) notes.push(WORDS.firstAidUnsure);
  return {
    kind: "exposure",
    headline: WORDS.exposureHeadline,
    firstAid,
    notes,
    emergency,
    region,
    citations: firstAid.length > 0 ? firstAid : [ruleCitation(WORDS.emergency)],
  };
}

// ---------------------------------------------------------------------------------------------
// Storage: "Which of these shouldn't be stored together?"

export interface StorageAnswer {
  kind: "storage";
  headline: string;
  /** Pairs to keep apart, with the reason. */
  apart: { a: string; b: string; reasons: string[] }[];
  notes: string[];
  citations: Citation[];
}

export function storageAnswer(products: readonly LabelRecord[]): StorageAnswer {
  const uniq = [...new Map(products.map((p) => [p.id, p])).values()];
  const apart: StorageAnswer["apart"] = [];
  const citations: Citation[] = [];
  for (let i = 0; i < uniq.length; i++) {
    for (let j = i + 1; j < uniq.length; j++) {
      const r = checkPair(uniq[i] as LabelRecord, uniq[j] as LabelRecord);
      if (r.verdict === "dont_use_together") {
        apart.push({ a: r.a, b: r.b, reasons: r.reasons });
        citations.push(...r.citations);
      }
    }
  }
  for (const p of uniq) for (const l of p.storage.value) citations.push(cite(p, "storage", l));
  const notes: string[] = uniq.filter(isUncertain).map((p) => WORDS.cantConfirm(p.name));
  if (citations.length === 0) citations.push(ruleCitation(WORDS.storeNoReaction));
  return {
    kind: "storage",
    headline: apart.length > 0 ? WORDS.storeApart : WORDS.storeNoReaction,
    apart,
    notes,
    citations: dedupe(citations),
  };
}

// ---------------------------------------------------------------------------------------------

/** The answer's source label, from the SDK's inferenceSource. Code-only answers are on device. */
export function sourceLabel(inferenceSource: string | undefined): string {
  return inferenceSource === "in_cloud" ? WORDS.online : WORDS.onDevice;
}
