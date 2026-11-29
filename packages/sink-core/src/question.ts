/**
 * Plain-code reading of a question: what kind it is, and which products it mentions. This is the
 * safety net under the on-device model: whatever the model picks, products named here are always
 * added, and chemicals named but not on the shelf ("vinegar") join as virtual products, so
 * "is it fine to mix bleach and vinegar?" is checked even with no vinegar scanned.
 */
import { nfc } from "./text.js";
import type { Color, Container, LabelRecord } from "./record.js";
import { kindsOf, type Kind } from "./rules.js";
import { virtualProduct } from "./safety.js";

export type QuestionKind = "exposure" | "storage" | "mix" | "other";

/**
 * Words in other languages. Latin-script words are matched as whole words (Unicode-aware, so
 * "piel", "verschluckt" and "ácido" work); Chinese, Japanese and Hindi words are matched as
 * written, since those scripts don't put spaces between words.
 */
const words = (latin: string, other = "") =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${latin})(?![\\p{L}\\p{N}])${other ? `|${other}` : ""}`, "iu");

const EXPOSURE_MORE = words(
  [
    // Spanish
    "ojos?|piel|(?<!(?:de|para) )manos?|cara|boca|trag\\p{L}*|beb[ií]\\p{L}*|ingiri\\p{L}*|ingeri\\p{L}*|inhal\\p{L}*|respir\\p{L}*|vapor(es)?|humos?|toc[óo]|tocad[oa]|salpic\\p{L}*|quem\\p{L}*|qu[ée] (hago|debo hacer|hacer)|emergencia|intoxic\\p{L}*|envenen\\p{L}*|v[óo]mit\\p{L}*|maread[oa]",
    // French
    "yeux|œil|oeil|peau|bouche|aval\\p{L}*|a bu|ing[ée]r\\p{L}*|inhal\\p{L}*|respir\\p{L}*|vapeurs?|touch\\p{L}*|[ée]clabouss\\p{L}*|br[ûu]l\\p{L}*|que (dois-je|faut-il) faire|que faire|urgence|intoxi\\p{L}*|vomi\\p{L}*",
    // German
    "augen?|haut|mund|verschluck\\p{L}*|getrunken|geschluckt|eingeatmet|einatm\\p{L}*|d[äa]mpfe|angefasst|ber[üu]hrt|gespritzt|ver[äa]tz\\p{L}*|was (soll|muss) ich tun|was tun|notfall|vergift\\p{L}*|erbroch\\p{L}*",
    // Dutch (more)
    "handen|gezicht|mond|oog|ingeslikt|ingeademd|aangeraakt|gespetterd|gemorst op",
  ].join("|"),
  "眼睛|眼里|皮肤|吞|喝了|吃了|吸入|闻到|碰到|溅|目に|皮膚|肌に|飲み込|飲んだ|吸い込|吸った|触っ|かかっ|आँख|आंख|त्वचा|निगल|पी लिया|साँस|सांस|छू",
);

const EXPOSURE =
  /(?<![\p{L}\p{N}])((on|in|op|in) (his|her|their|my|your|zijn|haar|mijn|je) (hands?|skin|face|arms?|legs?|mouth|hand|huid|gezicht|mond)|touch[\p{L}\p{N}_]*|swallow[\p{L}\p{N}_]*|drank|drink[\p{L}\p{N}_]*|ate|eaten|lick[\p{L}\p{N}_]*|in (his|her|their|my|your) (eyes?|mouth)|eyes?|skin|splash[\p{L}\p{N}_]*|spill[\p{L}\p{N}_]* on|burn[\p{L}\p{N}_]*|rash|itch[\p{L}\p{N}_]*|cough[\p{L}\p{N}_]*|breath[\p{L}\p{N}_]*|inhal[\p{L}\p{N}_]*|fumes?|dizzy|sick|vomit[\p{L}\p{N}_]*|poison[\p{L}\p{N}_]*|what (do|should|can) i do|help|emergency|aangeraakt|ingeslikt|gedronken|ogen|huid|ingeademd|wat moet ik doen|vergiftig[\p{L}\p{N}_]*|touch[ée]|aval[ée]|yeux|verschluckt|augen|ojos|tragado)(?![\p{L}\p{N}])/iu;
const STORAGE =
  /(?<![\p{L}\p{N}])(stor(e|ed|ing|age)|keep[\p{L}\p{N}_]*|shelf|shelves|cabinet|cupboard|under the sink|bewar[\p{L}\p{N}_]*|opberg[\p{L}\p{N}_]*|kast|ranger|lagern|guardar[\p{L}\p{N}_]*|almacen[\p{L}\p{N}_]*|stocker|aufbewahr[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|存放|保管|रख/iu;
const MIX =
  /(?<![\p{L}\p{N}])(together|mix[\p{L}\p{N}_]*|combin[\p{L}\p{N}_]*|same time|at once|after|then|and|with|samen|meng[\p{L}\p{N}_]*|combiner[\p{L}\p{N}_]*|tegelijk|met|na|ensemble|m[ée]lang[\p{L}\p{N}_]*|zusammen|mischen|juntos|juntas|junto|mezcl[\p{L}\p{N}_]*|y|con|despu[ée]s|et|avec|apr[èe]s|und|mit|nach)(?![\p{L}\p{N}])|\+|&|一起|混|一緒|混ぜ|एक साथ|मिला/iu;

const STRONG_MIX =
  /(?<![\p{L}\p{N}])(mix[\p{L}\p{N}_]*|combin[\p{L}\p{N}_]*|meng[\p{L}\p{N}_]*|m[ée]lang[\p{L}\p{N}_]*|mischen|mezcl[\p{L}\p{N}_]*|use[\p{L}\p{N}_]*(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])together|samen gebruik[\p{L}\p{N}_]*|usar[\p{L}\p{N}_]* juntos|utiliser ensemble|zusammen (verwenden|benutzen))(?![\p{L}\p{N}])|混合|混ぜ|मिला/iu;

const STORAGE_VERB =
  /(?<![\p{L}\p{N}])(stor(e|ed|ing|age)|bewar[\p{L}\p{N}_]*|opberg[\p{L}\p{N}_]*|lagern|ranger|guardar[\p{L}\p{N}_]*|almacen[\p{L}\p{N}_]*|stocker|aufbewahr[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|存放|保管/iu;

/** Plainly about storing ("shouldn't be stored together"): storage, whatever the model says. */
export function isStorageQuestion(text: string): boolean {
  text = nfc(text);
  return STORAGE_VERB.test(text) && !STRONG_MIX.test(text) && !isFirstAid(text);
}

// A person plus something that happened to them ("my kid got it on…", "the baby drank…"): first
// aid even without a body word. "I have kids at home" is not.
const PERSON =
  /(?<![\p{L}\p{N}])(kids?|child(ren)?|baby|babies|toddler|son|daughter|someone|somebody|he|she|they|kind(je|eren)?|peuter|zoon|dochter|iemand)(?![\p{L}\p{N}])/iu;
const INCIDENT =
  /(?<![\p{L}\p{N}])(got|gets|getting|has|had|touched|ate|drank|swallowed|licked|spilled|splashed|sprayed|put|chewed|is (coughing|crying|sick|vomiting)|kreeg|heeft|had|gedronken|gegeten|ingeslikt|gemorst|gespoten|gelikt)(?![\p{L}\p{N}])/iu;
const HAVE_AT_HOME =
  /(?<![\p{L}\p{N}])(have|hebben|heb)(?![\p{L}\p{N}])[^.?!]*(?<![\p{L}\p{N}])(kids?|children|kinderen|a baby)(?![\p{L}\p{N}])(?![^.?!]*(?<![\p{L}\p{N}])(got|touched|drank|ate|swallowed)(?![\p{L}\p{N}]))/iu;

/** Someone may be hurt: first aid comes first, from plain code, with no model wait. */
export function isFirstAid(text: string): boolean {
  text = nfc(text);
  if (EXPOSURE.test(text) || EXPOSURE_MORE.test(text)) return true;
  return PERSON.test(text) && INCIDENT.test(text) && !HAVE_AT_HOME.test(text);
}

/**
 * Every kind of question the text could be, most urgent first. A question can be several at once
 * ("I mixed these and now I'm coughing"); the caller answers each, exposure first.
 */
/** "… It was the dish liquid and hand soap." (a chip's re-ask): the product, not the question. */
const CHIP_SUFFIX =
  /\s*(?:(?<![\p{L}\p{N}])(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era |c'était |es war )(?:el producto |le produit |das produkt )?)[^.?!]+[.?!]?\s*$/iu;

export function classifyQuestion(full: string): QuestionKind[] {
  full = nfc(full);
  const text = full.replace(CHIP_SUFFIX, "");
  const kinds: QuestionKind[] = [];
  if (isFirstAid(text)) kinds.push("exposure");
  const storage = STORAGE.test(text);
  if (storage) kinds.push("storage");
  // "stored together" / "keep it next to" is storage, not mixing, unless a real mixing word is used.
  if (storage ? STRONG_MIX.test(text) : MIX.test(text)) kinds.push("mix");
  return kinds.length > 0 ? kinds : ["other"];
}

/** Words that never identify a product on their own. */
const GENERIC = new Set([
  "limpiador",
  "limpiadora",
  "producto",
  "nettoyant",
  "produit",
  "reiniger",
  "produkt",
  "líquido",
  "liquide",
  "para",
  "pour",
  "für",
  "voor",
  "con",
  "avec",
  "mit",
  "met",
  "les",
  "las",
  "los",
  "der",
  "die",
  "das",
  "het",
  "und",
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
  [
    /(?<![\p{L}\p{N}])dish ?wash(ing)?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])washing[- ]up(?![\p{L}\p{N}])/iu,
    "dish soap afwasmiddel",
  ],
  [/(?<![\p{L}\p{N}])hand ?wash(?![\p{L}\p{N}])/iu, "soap handzeep"],
  [/(?<![\p{L}\p{N}])toilet(?![\p{L}\p{N}])/iu, "wc wc-reiniger"],
  // Everyday words in Spanish, French and German (plain code; the model also matches by meaning).
  [
    /(?<![\p{L}\p{N}])dish(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])dishwashing(?![\p{L}\p{N}])/iu,
    "lavavajillas platos vaisselle spülmittel",
  ],
  [/(?<![\p{L}\p{N}])toilet(?![\p{L}\p{N}])/iu, "inodoro inodoros váter toilettes toilette"],
  [
    /(?<![\p{L}\p{N}])glass(?![\p{L}\p{N}])/iu,
    "cristales limpiacristales vidrio vitres glasreiniger",
  ],
  [
    /(?<![\p{L}\p{N}])descaler(?![\p{L}\p{N}])/iu,
    "desincrustante descalcificador antical détartrant entkalker",
  ],
  [
    /(?<![\p{L}\p{N}])all-purpose(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])multi-surface(?![\p{L}\p{N}])/iu,
    "multiusos multi-usages allzweckreiniger",
  ],
  [/(?<![\p{L}\p{N}])hand soap(?![\p{L}\p{N}])/iu, "jabón manos handzeep savon handseife"],
  [/(?<![\p{L}\p{N}])disinfectant(?![\p{L}\p{N}])/iu, "desinfectante désinfectant desinfektion"],
  [
    /(?<![\p{L}\p{N}])dishwasher(?![\p{L}\p{N}])/iu,
    "vaatwas vaatwastablet lavaplatos lave-vaisselle geschirrspüler",
  ],
];

function distinctiveWords(r: LabelRecord): string[] {
  const own = Object.values(r.names ?? {}).join(" ");
  const base = `${r.name} ${r.productType.value} ${own}`;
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
  [
    "hypochlorite",
    words(
      "bleach|javel|eau de javel|bleek\\p{L}*|chlorine|lej[ií]a|cloro|chlore|bleichmittel|bleiche|chlorbleiche",
      "漂白|次氯酸|塩素系|ब्लीच",
    ),
  ],
  [
    "acid",
    words(
      "vinegar|azijn|vinaigre|essig|vinagre|lemon juice|citric acid|acid|descaler|ontkalker|[áa]cidos?|acides?|s[äa]uren?|zuur|zuren|descalcificador|desincrustante|antical|d[ée]tartrant|entkalker|zitronens[äa]ure",
      "醋|酸|酢|सिरका|एसिड",
    ),
  ],
  ["ammonia", words("ammonia|ammoniak|ammoniaque|amon[ií]aco", "氨水|アンモニア|अमोनिया")],
  ["alcohol", words("rubbing alcohol|alcohol|alkohol|spiritus|alcool", "酒精|アルコール|अल्कोहल")],
  [
    "hydrogen_peroxide",
    words(
      "hydrogen peroxide|peroxide|waterstofperoxide|agua oxigenada|per[óo]xido|eau oxyg[ée]n[ée]e|wasserstoffperoxid",
      "过氧化氢|双氧水|過酸化水素",
    ),
  ],
  [
    "drain_cleaner",
    words(
      "drain (cleaners?|openers?|uncloggers?)|ontstoppers?|desatascador\\p{L}*|d[ée]boucheurs?|abflussreiniger",
      "管道疏通|パイプクリーナー",
    ),
  ],
];

/**
 * What to call a chemical that is in the answer but not on the shelf ("virtual:acid"): the word
 * the question used ("vinegar"), else the kind itself. Display only; the rules use the kind.
 */
export function virtualName(id: string, question: string): string {
  const kind = id.replace(/^virtual:/, "");
  const re = KIND_KEYWORD_WORDS.find(([k]) => k === kind)?.[1];
  const m = re?.exec(nfc(question));
  return m ? m[0].toLowerCase() : kind.replace(/_/g, " ");
}

const BODY_MENTION =
  /(?<![\p{L}\p{N}])(on|in|into|op) (his|her|their|my|your|the|a|zijn|haar|hun|mijn|je|de) (hands?|skin|face|arms?|legs?|mouth|eyes?|huid|gezicht|mond|ogen|oog|handen)(?![\p{L}\p{N}])/giu;

export interface Resolved {
  /** Shelf products the question names. */
  shelf: LabelRecord[];
  /** Chemicals named in the question that no named shelf product has. */
  virtual: LabelRecord[];
  /**
   * Products the question can't tell apart (two dish soaps, no colour that settles it). All of them
   * are in `shelf` too: a safety answer covers both; any other answer asks "Which one?".
   */
  ambiguous: LabelRecord[][];
}

const COLOR_WORDS: Readonly<Record<Color, string>> = {
  red: "red|rood|rode",
  orange: "orange|oranje",
  yellow: "yellow|geel|gele",
  green: "green|groen|groene",
  blue: "blue|blauw|blauwe",
  purple: "purple|paars|paarse",
  pink: "pink|roze",
  white: "white|wit|witte",
  clear: "clear|see-through|transparent|transparant|doorzichtig\\p{L}*",
  black: "black|zwart|zwarte",
  brown: "brown|bruin|bruine",
  silver: "silver|zilver\\p{L}*",
  gray: "gr[ae]y|grijs|grijze",
};
const CONTAINER_WORDS: Readonly<Partial<Record<Container, string>>> = {
  spray: "spray|sprayer|spray bottle|spuit|spuitfles",
  aerosol: "aerosol|spray can|spuitbus",
  wipes: "wipes?|doekjes",
  pods: "pods?|tabs?|tablets?|capsules?|tabletten",
  pump: "pump|pomp|pompje",
  gel_bottle: "gel",
  jug: "jug|big bottle",
  refill_pouch: "refill|navulling|navulzak",
};
const word = (alts: string) => new RegExp(`(^|[^\\p{L}\\p{N}])(${alts})(?![\\p{L}\\p{N}])`, "iu");
const BIG =
  /(?<![\p{L}\p{N}])(big|bigger|biggest|large|larger|largest|groot|grote|grootste)(?![\p{L}\p{N}])/iu;
const SMALL =
  /(?<![\p{L}\p{N}])(small|smaller|smallest|little|klein|kleine|kleinste)(?![\p{L}\p{N}])/iu;

/** How many of the visible things the question says ("the orange one", "the spray") fit this product. */
export function appearanceScore(
  text: string,
  r: LabelRecord,
  among: readonly LabelRecord[] = [r],
): number {
  text = nfc(text);
  const a = r.appearance;
  if (!a) return 0;
  let n = 0;
  for (const c of a.colors) if (word(COLOR_WORDS[c]).test(text)) n++;
  const cw = CONTAINER_WORDS[a.container];
  if (cw && word(cw).test(text)) n++;
  if (a.scent && word(a.scent.replace(/[^\p{L} ]/gu, "")).test(text)) n++;
  const sizes = among
    .map((x) => x.appearance?.sizeMl ?? null)
    .filter((x): x is number => x !== null);
  if (a.sizeMl !== null && sizes.length > 1) {
    if (BIG.test(text) && a.sizeMl === Math.max(...sizes)) n++;
    if (SMALL.test(text) && a.sizeMl === Math.min(...sizes)) n++;
  }
  return n;
}

/**
 * Keep the products in a tie that the question's own words settle. The chip re-ask ("… It was the
 * dish liquid and hand soap.") names one exactly. How it looks ("the orange one", "the big one")
 * settles a tie only when `narrow` (not a safety question: there, "spray" may be a verb, and
 * keeping every candidate only adds caution).
 */
function settle(text: string, group: readonly LabelRecord[], narrow: boolean): LabelRecord[] {
  const chip =
    /(?:(?<![\p{L}\p{N}])(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era|c'était|es war) (?:el producto |le produit |das produkt )?)([^.?!]+)[.?!]?\s*$/iu.exec(
      text,
    );
  if (chip) {
    const said = (chip[1] as string).trim().toLowerCase();
    const exact = group.filter((r) =>
      [r.name, ...Object.values(r.names ?? {})].some((n) => n?.toLowerCase() === said),
    );
    if (exact.length > 0) return exact;
  }
  if (!narrow) return [...group];
  const scores = group.map((r) => appearanceScore(text, r, group));
  const best = Math.max(...scores);
  return best > 0 ? group.filter((_, i) => scores[i] === best) : [...group];
}

/** A chemical word picks shelf products whose own name or type says it ("bleach" → the bleaches). */
const KIND_NAMES: Readonly<Partial<Record<Kind, RegExp>>> = {
  hypochlorite: /(?<![\p{L}\p{N}])(bleach|chlorine|javel|bleek[\p{L}\p{N}_]*|chloor)/iu,
  acid: /(?<![\p{L}\p{N}])(acid|descal[\p{L}\p{N}_]*|vinegar|limescale|ontkalk[\p{L}\p{N}_]*|azijn)/iu,
  ammonia: /(?<![\p{L}\p{N}])ammonia/iu,
  alcohol: /(?<![\p{L}\p{N}])(alcohol|ethanol|isopropyl|spiritus)/iu,
  hydrogen_peroxide: /(?<![\p{L}\p{N}])peroxide/iu,
  drain_cleaner: /(?<![\p{L}\p{N}])(drain|ontstop[\p{L}\p{N}_]*)/iu,
};

// "the orange one", "de blauwe", "that spray": a product named only by how it looks.
const POINTING = /(?<![\p{L}\p{N}])(the|that|this|de|het|die|deze|dat)\s+(\p{L}+\s+)?/giu;

/**
 * Products a question mentions. A shelf product counts when one of its distinctive name words is in
 * the question; for each word, only the products with the most matching words are kept (ties keep
 * all: over-including only adds "don't"). Then every chemical kind named in the question adds all
 * shelf products of that kind, or a virtual product when the shelf has none.
 */
export function resolveProducts(
  text: string,
  shelf: readonly LabelRecord[],
  opts: { narrow?: boolean } = {},
): Resolved {
  text = nfc(text);
  const narrow = opts.narrow ?? classifyQuestion(text)[0] === "other";
  // "on their hand", "in my eye": where it happened, never which product ("hand washing dishes").
  const q = ` ${text.toLowerCase().replace(BODY_MENTION, " ")} `;
  const hits = shelf.map((r) => ({
    r,
    words: distinctiveWords(r).filter((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w}`, "u").test(q)),
  }));
  // Best match first (most words, then the largest share of the product's own words). A product
  // joins only if it covers a question word no chosen product covers, or matches exactly the same
  // words as one (two "dishwashing liquids"): "the chlorine bleach and the toilet bowl cleaner"
  // is not also the "bleach toilet cleaner gel".
  const ranked = hits
    .filter((h) => h.words.length > 0)
    .map((h) => ({ ...h, share: h.words.length / Math.max(1, distinctiveWords(h.r).length) }))
    .sort((x, y) => y.words.length - x.words.length || y.share - x.share);
  const chosen = new Set<LabelRecord>();
  const covered = new Set<string>();
  const groups = new Map<string, LabelRecord[]>();
  for (const h of ranked) {
    const key = [...h.words].sort().join(" ");
    if (h.words.some((w) => !covered.has(w)) || groups.has(key)) {
      groups.set(key, [...(groups.get(key) ?? []), h.r]);
      h.words.forEach((w) => covered.add(w));
    }
  }
  const ambiguous: LabelRecord[][] = [];
  for (const g of groups.values()) {
    const kept = g.length > 1 ? settle(text, g, narrow) : g;
    kept.forEach((r) => chosen.add(r));
    if (kept.length > 1) ambiguous.push(kept);
  }
  // No product named by its words, but pointed at by how it looks ("the orange one").
  if (chosen.size === 0) {
    const pointed = [...text.matchAll(POINTING)].map((m) => text.slice(m.index ?? 0));
    const looks = shelf
      .map((r) => ({
        r,
        n: Math.max(0, ...pointed.map((p) => appearanceScore(p.slice(0, 40), r, shelf))),
      }))
      .filter((x) => x.n > 0);
    const best = Math.max(0, ...looks.map((x) => x.n));
    const fit = looks.filter((x) => x.n === best).map((x) => x.r);
    fit.forEach((r) => chosen.add(r));
    if (fit.length > 1) ambiguous.push(fit);
  }

  const virtual: LabelRecord[] = [];
  for (const [kind, re] of KIND_KEYWORD_WORDS) {
    const m = re.exec(text);
    if (!m) continue;
    // A product named by its own words already stands for this kind; otherwise every shelf product
    // of the kind joins ("mag ik bleek…" with two bleaches): over-including only ever adds "don't".
    const many =
      /(?<![\p{L}\p{N}])(both|all|each|beide|alle)(?![\p{L}\p{N}])/iu.test(text) ||
      /s$/i.test(m[0]);
    if (!many && [...chosen].some((r) => kindsOf(r).has(kind))) continue;
    const says = KIND_NAMES[kind];
    const ofKind = shelf.filter(
      (r) => kindsOf(r).has(kind) && (!says || says.test(`${r.name} ${r.productType.value}`)),
    );
    if (ofKind.length > 0) ofKind.forEach((r) => chosen.add(r));
    else virtual.push(virtualProduct(kind, m[0].toLowerCase()));
  }
  return { shelf: [...chosen], virtual, ambiguous };
}

/**
 * Phrases that claim a combination (or a product) is safe. The UI never shows text that matches:
 * model text that does is replaced by the safety layer's own wording.
 */
const SAFE_CLAIMS: readonly RegExp[] = [
  /(?<![\p{L}\p{N}])(is|are|it'?s|that'?s|they'?re|totally|perfectly|completely|generally|usually)\s+(safe|fine|ok|okay|harmless|alright|all right)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])safe(ly)?\s+(to\s+)?(mix|combine|use|store|together)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])safe (combination|mix|pair)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])can\s+(safely\s+)?(be\s+)?(mix|mixed|combine|combined|use[ds]? together)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(no|zero|little)\s+(risk|problem|danger in)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])go (ahead|for it)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])won'?t (hurt|harm)(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])nothing to worry(?![\p{L}\p{N}])/iu,
  /(?<![\p{L}\p{N}])(veilig|ongevaarlijk|geen probleem|sans danger|sicher|seguro)(?![\p{L}\p{N}])/iu,
];

/**
 * The same, per answer language (hand-written lists; test/locales.test.ts runs every locale's
 * strings and answers through them). Checked for every text whatever its language.
 */
export const NEVER_SAFE_BY_LANG: Readonly<Record<string, readonly RegExp[]>> = {
  es: [
    /(?<![\p{L}\p{N}])segur[oa]s?(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])sin (peligro|riesgo|problema)s?(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])no (hay|pasa) (ningún |ning[uú]n )?(problema|peligro|riesgo|nada)/iu,
    /(?<![\p{L}\p{N}])inofensiv/iu,
    /(?<![\p{L}\p{N}])se pueden? (mezclar|usar juntos)/iu,
    /(?<![\p{L}\p{N}])puede(s|n)? mezclar/iu,
  ],
  nl: [
    /(?<![\p{L}\p{N}])veilig/iu,
    /(?<![\p{L}\p{N}])ongevaarlijk/iu,
    /(?<![\p{L}\p{N}])geen (probleem|risico|gevaar)(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])kan geen kwaad(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])onschadelijk/iu,
    /(?<![\p{L}\p{N}])mag je (gerust )?(mengen|samen gebruiken)/iu,
  ],
  fr: [
    /(?<![\p{L}\p{N}])sûr(e|s|es)?(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])sans (danger|risque|probl[eè]me)/iu,
    /(?<![\p{L}\p{N}])aucun (risque|probl[eè]me|danger)(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])pas de (probl[eè]me|risque)(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])inoffensi/iu,
    /(?<![\p{L}\p{N}])vous pouvez (les )?(m[ée]langer|utiliser ensemble)/iu,
  ],
  de: [
    /(?<![\p{L}\p{N}])sicher(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])ungef[äa]hrlich/iu,
    /(?<![\p{L}\p{N}])kein(e)? (problem|risiko|gefahr)(?![\p{L}\p{N}])/iu,
    /(?<![\p{L}\p{N}])unbedenklich/iu,
    /(?<![\p{L}\p{N}])harmlos/iu,
    /(?<![\p{L}\p{N}])bedenkenlos/iu,
    /(?<![\p{L}\p{N}])k[öo]nnen (sie )?(gemischt|zusammen verwendet) werden/iu,
  ],
  zh: [/安全/u, /没问题|没有问题/u, /无害/u, /可以混合|可以一起用/u],
  ja: [/安全/u, /問題(ない|ありません)/u, /大丈夫/u, /無害/u, /混ぜても(いい|大丈夫)/u],
  hi: [/सुरक्षित/u, /कोई (समस्या|ख़तरा|खतरा) नहीं/u, /हानिरहित/u],
};

export function containsSafetyClaim(text: string): boolean {
  text = nfc(text);
  return (
    SAFE_CLAIMS.some((re) => re.test(text)) ||
    Object.values(NEVER_SAFE_BY_LANG).some((l) => l.some((re) => re.test(text)))
  );
}
