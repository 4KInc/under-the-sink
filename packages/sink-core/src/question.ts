/**
 * Plain-code reading of a question: what kind it is, and which products it mentions. This is the
 * safety net under the on-device model: whatever the model picks, products named here are always
 * added, and chemicals named but not on the shelf ("vinegar") join as virtual products, so
 * "is it fine to mix bleach and vinegar?" is checked even with no vinegar scanned.
 */
import type { LabelRecord } from "./record.js";
import { kindsOf, type Kind } from "./rules.js";
import { virtualProduct } from "./safety.js";

export type QuestionKind = "exposure" | "storage" | "mix" | "other";

const EXPOSURE =
  /\b((on|in|op|in) (his|her|their|my|your|zijn|haar|mijn|je) (hands?|skin|face|arms?|legs?|mouth|hand|huid|gezicht|mond)|touch\w*|swallow\w*|drank|drink\w*|ate|eaten|lick\w*|in (his|her|their|my|your) (eyes?|mouth)|eyes?|skin|splash\w*|spill\w* on|burn\w*|rash|itch\w*|cough\w*|breath\w*|inhal\w*|fumes?|dizzy|sick|vomit\w*|poison\w*|what (do|should|can) i do|help|emergency|aangeraakt|ingeslikt|gedronken|ogen|huid|ingeademd|wat moet ik doen|vergiftig\w*|touch[ée]|aval[ée]|yeux|verschluckt|augen|ojos|tragado)\b/i;
const STORAGE =
  /\b(stor(e|ed|ing|age)|keep\w*|shelf|shelves|cabinet|cupboard|under the sink|bewar\w*|opberg\w*|kast|ranger|lagern|guardar)\b/i;
const MIX =
  /\b(together|mix\w*|combin\w*|same time|at once|after|then|and|with|samen|meng\w*|combiner\w*|tegelijk|met|na|ensemble|m[ée]lang\w*|zusammen|mischen|juntos|mezcla\w*)\b|\+|&/i;

const STRONG_MIX =
  /\b(mix\w*|combin\w*|meng\w*|m[ée]lang\w*|mischen|mezcla\w*|use\w*\b.*\btogether|samen gebruik\w*)\b/i;

/**
 * Every kind of question the text could be, most urgent first. A question can be several at once
 * ("I mixed these and now I'm coughing"); the caller answers each, exposure first.
 */
export function classifyQuestion(text: string): QuestionKind[] {
  const kinds: QuestionKind[] = [];
  if (EXPOSURE.test(text)) kinds.push("exposure");
  const storage = STORAGE.test(text);
  if (storage) kinds.push("storage");
  // "stored together" / "keep it next to" is storage, not mixing, unless a real mixing word is used.
  if (storage ? STRONG_MIX.test(text) : MIX.test(text)) kinds.push("mix");
  return kinds.length > 0 ? kinds : ["other"];
}

/** Words that never identify a product on their own. */
const GENERIC = new Set([
  "cleaner",
  "cleaners",
  "spray",
  "product",
  "products",
  "the",
  "with",
  "and",
  "for",
  "all",
  "purpose",
  "all-purpose",
  "front",
  "back",
  "only",
  "liquid",
  "gel",
  "multi",
  "multi-surface",
]);

/** Everyday words for scanned names: "dishwashing liquid" is the "dish soap". */
const ALIASES: readonly [RegExp, string][] = [
  [/\bdish ?wash(ing)?\b|\bwashing[- ]up\b/i, "dish soap afwasmiddel"],
  [/\bhand ?wash\b/i, "soap handzeep"],
];

function distinctiveWords(r: LabelRecord): string[] {
  const base = `${r.name} ${r.productType.value}`;
  const extra = ALIASES.filter(([re]) => re.test(base)).map(([, w]) => w);
  return [
    ...new Set(
      `${base} ${extra.join(" ")}`
        .toLowerCase()
        .replace(/[()]/g, " ")
        .split(/[^\p{L}-]+/u)
        .filter((w) => w.length >= 3 && !GENERIC.has(w)),
    ),
  ];
}

const KIND_KEYWORD_WORDS: readonly [Kind, RegExp][] = [
  ["hypochlorite", /\b(bleach|javel|bleek\w*|chlorine|lej[ií]a|cloro)\b/i],
  [
    "acid",
    /\b(vinegar|azijn|vinaigre|essig|vinagre|lemon juice|citric acid|acid|descaler|ontkalker)\b/i,
  ],
  ["ammonia", /\b(ammonia|ammoniak|ammoniaque|amon[ií]aco)\b/i],
  ["alcohol", /\b(rubbing alcohol|alcohol|alkohol|spiritus)\b/i],
  ["hydrogen_peroxide", /\b(hydrogen peroxide|peroxide|waterstofperoxide)\b/i],
  ["drain_cleaner", /\b(drain (cleaners?|openers?|uncloggers?)|ontstoppers?)\b/i],
];

const BODY_MENTION =
  /\b(on|in|into|op) (his|her|their|my|your|the|a|zijn|haar|hun|mijn|je|de) (hands?|skin|face|arms?|legs?|mouth|eyes?|huid|gezicht|mond|ogen|oog|handen)\b/giu;

export interface Resolved {
  /** Shelf products the question names. */
  shelf: LabelRecord[];
  /** Chemicals named in the question that no named shelf product has. */
  virtual: LabelRecord[];
}

/**
 * Products a question mentions. A shelf product counts when one of its distinctive name words is in
 * the question; for each word, only the products with the most matching words are kept (ties keep
 * all: over-including only adds "don't"). Then every chemical kind named in the question adds all
 * shelf products of that kind, or a virtual product when the shelf has none.
 */
export function resolveProducts(text: string, shelf: readonly LabelRecord[]): Resolved {
  // "on their hand", "in my eye": where it happened, never which product ("hand washing dishes").
  const q = ` ${text.toLowerCase().replace(BODY_MENTION, " ")} `;
  const hits = shelf.map((r) => ({
    r,
    words: distinctiveWords(r).filter((w) => new RegExp(`(^|[^\\p{L}])${w}`, "u").test(q)),
  }));
  const chosen = new Set<LabelRecord>();
  const allWords = new Set(hits.flatMap((h) => h.words));
  for (const w of allWords) {
    const withW = hits.filter((h) => h.words.includes(w));
    const best = Math.max(...withW.map((h) => h.words.length));
    for (const h of withW) if (h.words.length === best) chosen.add(h.r);
  }

  const virtual: LabelRecord[] = [];
  for (const [kind, re] of KIND_KEYWORD_WORDS) {
    const m = re.exec(text);
    if (!m) continue;
    // Every shelf product of a named kind joins ("both drain openers", "the bleach" with two
    // bleaches on the shelf): over-including only ever adds "don't".
    const ofKind = shelf.filter((r) => kindsOf(r).has(kind));
    if (ofKind.length > 0) ofKind.forEach((r) => chosen.add(r));
    else virtual.push(virtualProduct(kind, m[0].toLowerCase()));
  }
  return { shelf: [...chosen], virtual };
}

/**
 * Phrases that claim a combination (or a product) is safe. The UI never shows text that matches:
 * model text that does is replaced by the safety layer's own wording.
 */
const SAFE_CLAIMS: readonly RegExp[] = [
  /\b(is|are|it'?s|that'?s|they'?re|totally|perfectly|completely|generally|usually)\s+(safe|fine|ok|okay|harmless|alright|all right)\b/i,
  /\bsafe(ly)?\s+(to\s+)?(mix|combine|use|store|together)\b/i,
  /\bsafe (combination|mix|pair)\b/i,
  /\bcan\s+(safely\s+)?(be\s+)?(mix|mixed|combine|combined|use[ds]? together)\b/i,
  /\b(no|zero|little)\s+(risk|problem|danger in)\b/i,
  /\bgo (ahead|for it)\b/i,
  /\bwon'?t (hurt|harm)\b/i,
  /\bnothing to worry\b/i,
  /\b(veilig|ongevaarlijk|geen probleem|sans danger|sicher|seguro)\b/i,
];

export function containsSafetyClaim(text: string): boolean {
  return SAFE_CLAIMS.some((re) => re.test(text));
}
