/**
 * The fixed chemistry: which hazard kinds must never meet, and how to spot a kind named in printed
 * label text or in a question (English, Dutch, French, German, Spanish keywords).
 */
import { nfc } from "./text.js";
import { LOW_CONFIDENCE, type HazardClass, type LabelRecord } from "./record.js";

/** A hazard class, or the drain-cleaner flag (any two drain cleaners are a dangerous pair). */
export type Kind = HazardClass | "drain_cleaner";

export interface PairRule {
  readonly id: string;
  readonly a: Kind;
  readonly b: Kind;
  /** One plain line: what happens. */
  readonly reason: string;
}

export const DANGEROUS_PAIRS: readonly PairRule[] = [
  {
    id: "bleach+acid",
    a: "hypochlorite",
    b: "acid",
    reason: "Bleach and acids together release chlorine gas, which harms your lungs.",
  },
  {
    id: "bleach+ammonia",
    a: "hypochlorite",
    b: "ammonia",
    reason: "Bleach and ammonia together release chloramine gas, which harms your lungs.",
  },
  {
    id: "bleach+alcohol",
    a: "hypochlorite",
    b: "alcohol",
    reason: "Bleach and alcohol together can make chloroform and other harmful gases.",
  },
  {
    id: "bleach+peroxide",
    a: "hypochlorite",
    b: "hydrogen_peroxide",
    reason: "Bleach and hydrogen peroxide react strongly with each other and can splash or burn.",
  },
  {
    id: "peroxide+acid",
    a: "hydrogen_peroxide",
    b: "acid",
    reason:
      "Hydrogen peroxide and acids such as vinegar together make peracetic acid, which burns skin, eyes and lungs.",
  },
  {
    id: "drain+drain",
    a: "drain_cleaner",
    b: "drain_cleaner",
    reason: "Two drain cleaners together can react violently, boil and splash.",
  },
];

/** Plain words for each kind, used in "the label says not to use it with …". */
export const KIND_WORDS: Readonly<Record<Kind, string>> = {
  hypochlorite: "bleach",
  acid: "acids",
  ammonia: "ammonia",
  alcohol: "alcohol",
  hydrogen_peroxide: "hydrogen peroxide",
  quaternary_ammonium: "disinfectants",
  solvent: "solvents",
  pesticide: "pesticides",
  enzyme_or_surfactant: "detergents",
  unknown: "other products",
  drain_cleaner: "drain cleaners",
};

export function kindsOf(r: LabelRecord): Set<Kind> {
  const k = new Set<Kind>(r.hazardClasses.value);
  if (r.isDrainCleaner.value) k.add("drain_cleaner");
  return k;
}

/** Unknown class, or the reader wasn't sure of the classes: the safety layer can't confirm. */
export function isUncertain(r: LabelRecord): boolean {
  return r.hazardClasses.value.includes("unknown") || r.hazardClasses.confidence < LOW_CONFIDENCE;
}

/** Every rule that fires for this pair, in table order. */
export function matchPairRules(a: LabelRecord, b: LabelRecord): PairRule[] {
  const ka = kindsOf(a);
  const kb = kindsOf(b);
  return DANGEROUS_PAIRS.filter(
    (r) => (ka.has(r.a) && kb.has(r.b)) || (ka.has(r.b) && kb.has(r.a)),
  );
}

/**
 * Kinds named in text. Word starts are anchored so "zuurstof" (oxygen) isn't "zuur" (acid) and
 * quaternary "ammonium chloride" isn't ammonia.
 */
const NAMED: readonly { kind: Kind; re: RegExp }[] = [
  {
    kind: "hypochlorite",
    re: /(?<![\p{L}\p{N}])(bleach[\p{L}\p{N}_]*|chlorine|hypochlori[\p{L}\p{N}_]*|javel[\p{L}\p{N}_]*|bleek[\p{L}\p{N}_]*|chloor[\p{L}\p{N}_]*|chlore|chlor|lej[ií]a|cloro|bleichmittel|chlorbleiche)(?![\p{L}\p{N}])/iu,
  },
  {
    kind: "acid",
    re: /(?<![\p{L}\p{N}])(acids?|acidic|vinegar|zuur|zuren|zure|azijn|acides?|vinaigre|s[äa]uren?|essig|[áa]cidos?|vinagre|descal[\p{L}\p{N}_]*|ontkalk[\p{L}\p{N}_]*|d[ée]tartrant[\p{L}\p{N}_]*|entkalk[\p{L}\p{N}_]*|kalkreiniger|kalkaanslag ?reiniger)(?![\p{L}\p{N}])/iu,
  },
  {
    kind: "ammonia",
    re: /(?<![\p{L}\p{N}])(ammonia|ammoniak|ammoniaque|amon[ií]aco|ammonium hydroxide|ammoniumhydroxide)(?![\p{L}\p{N}])/iu,
  },
  {
    kind: "alcohol",
    re: /(?<![\p{L}\p{N}])(rubbing alcohol|alcohol|alkohol|spiritus|isopropanol|ethanol)(?![\p{L}\p{N}])/iu,
  },
  {
    kind: "hydrogen_peroxide",
    re: /(?<![\p{L}\p{N}])(hydrogen peroxide|peroxide|waterstofperoxide|eau oxyg[ée]n[ée]e|wasserstoffperoxid|per[óo]xido)(?![\p{L}\p{N}])/iu,
  },
  {
    kind: "drain_cleaner",
    re: /(?<![\p{L}\p{N}])(drain (cleaners?|openers?)|ontstopp[\p{L}\p{N}_]*|d[ée]boucheur[\p{L}\p{N}_]*|abflussreiniger|destapacaños)(?![\p{L}\p{N}])/iu,
  },
  { kind: "enzyme_or_surfactant", re: /(?<![\p{L}\p{N}])(detergents?)(?![\p{L}\p{N}])/iu },
  { kind: "quaternary_ammonium", re: /(?<![\p{L}\p{N}])(quaternary|quats?)(?![\p{L}\p{N}])/iu },
];

/**
 * A label that warns about a gas it gives off ("may release dangerous gases (chlorine)",
 * "hazardous gases, such as chlorine") isn't naming another product. Remove those phrases first.
 */
const GAS_MENTIONS = [
  /\(\s*(chlorine|chloor|chlore|chlor|cloro)\s*\)/gi,
  /(?<![\p{L}\p{N}])(chlorine|chloor|chlor|cloro)[\s-]?gas[\p{L}\p{N}_]*/giu,
  /(?<![\p{L}\p{N}])(such as|like|zoals|comme|wie|como)\s+(chlorine|chloor|chlore|chlor|cloro)(?![\p{L}\p{N}])/giu,
];

export function namedKinds(text: string): Set<Kind> {
  text = nfc(text);
  let t = text;
  for (const re of GAS_MENTIONS) t = t.replace(re, " ");
  const out = new Set<Kind>();
  for (const n of NAMED) if (n.re.test(t)) out.add(n.kind);
  return out;
}

/** Product types a warning may name ("Do not use with toilet bowl cleaners"). */
const TYPE_WORDS: readonly { re: RegExp; matches: RegExp }[] = [
  {
    re: /(?<![\p{L}\p{N}])toilet ?(bowl )?cleaners?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])toiletreinig[\p{L}\p{N}_]*|(?<![\p{L}\p{N}])wc-?reinig[\p{L}\p{N}_]*/iu,
    matches: /toilet|wc/i,
  },
  {
    re: /(?<![\p{L}\p{N}])rust removers?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])roestverwijder[\p{L}\p{N}_]*/iu,
    matches: /rust|roest/i,
  },
  {
    re: /(?<![\p{L}\p{N}])oven cleaners?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])ovenreinig[\p{L}\p{N}_]*/iu,
    matches: /oven/i,
  },
];

/** True when the text names the other product's own type (by its name or product type). */
export function namesProductType(text: string, other: LabelRecord): boolean {
  text = nfc(text);
  const otherType = `${other.name} ${other.productType.value}`;
  return TYPE_WORDS.some((t) => t.re.test(text) && t.matches.test(otherType));
}
