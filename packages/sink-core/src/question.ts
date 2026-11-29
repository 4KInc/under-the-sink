/**
 * Plain-code reading of a question: what kind it is, and which products it mentions. This is the
 * safety net under the on-device model: whatever the model picks, products named here are always
 * added, and chemicals named but not on the shelf ("vinegar") join as virtual products, so
 * "is it fine to mix bleach and vinegar?" is checked even with no vinegar scanned.
 */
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
  new RegExp(`(?<![\\p{L}])(?:${latin})(?![\\p{L}])${other ? `|${other}` : ""}`, "iu");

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
  /\b((on|in|op|in) (his|her|their|my|your|zijn|haar|mijn|je) (hands?|skin|face|arms?|legs?|mouth|hand|huid|gezicht|mond)|touch\w*|swallow\w*|drank|drink\w*|ate|eaten|lick\w*|in (his|her|their|my|your) (eyes?|mouth)|eyes?|skin|splash\w*|spill\w* on|burn\w*|rash|itch\w*|cough\w*|breath\w*|inhal\w*|fumes?|dizzy|sick|vomit\w*|poison\w*|what (do|should|can) i do|help|emergency|aangeraakt|ingeslikt|gedronken|ogen|huid|ingeademd|wat moet ik doen|vergiftig\w*|touch[ée]|aval[ée]|yeux|verschluckt|augen|ojos|tragado)\b/i;
const STORAGE =
  /\b(stor(e|ed|ing|age)|keep\w*|shelf|shelves|cabinet|cupboard|under the sink|bewar\w*|opberg\w*|kast|ranger|lagern|guardar\w*|almacen\w*|stocker|aufbewahr\w*)\b|存放|保管|रख/i;
const MIX =
  /\b(together|mix\w*|combin\w*|same time|at once|after|then|and|with|samen|meng\w*|combiner\w*|tegelijk|met|na|ensemble|m[ée]lang\w*|zusammen|mischen|juntos|juntas|junto|mezcl\w*|y|con|despu[ée]s|et|avec|apr[èe]s|und|mit|nach)\b|\+|&|一起|混|一緒|混ぜ|एक साथ|मिला/i;

const STRONG_MIX =
  /\b(mix\w*|combin\w*|meng\w*|m[ée]lang\w*|mischen|mezcl\w*|use\w*\b.*\btogether|samen gebruik\w*|usar\w* juntos|utiliser ensemble|zusammen (verwenden|benutzen))\b|混合|混ぜ|मिला/i;

const STORAGE_VERB =
  /\b(stor(e|ed|ing|age)|bewar\w*|opberg\w*|lagern|ranger|guardar\w*|almacen\w*|stocker|aufbewahr\w*)\b|存放|保管/i;

/** Plainly about storing ("shouldn't be stored together"): storage, whatever the model says. */
export function isStorageQuestion(text: string): boolean {
  return STORAGE_VERB.test(text) && !STRONG_MIX.test(text) && !isFirstAid(text);
}

// A person plus something that happened to them ("my kid got it on…", "the baby drank…"): first
// aid even without a body word. "I have kids at home" is not.
const PERSON =
  /\b(kids?|child(ren)?|baby|babies|toddler|son|daughter|someone|somebody|he|she|they|kind(je|eren)?|peuter|zoon|dochter|iemand)\b/i;
const INCIDENT =
  /\b(got|gets|getting|has|had|touched|ate|drank|swallowed|licked|spilled|splashed|sprayed|put|chewed|is (coughing|crying|sick|vomiting)|kreeg|heeft|had|gedronken|gegeten|ingeslikt|gemorst|gespoten|gelikt)\b/i;
const HAVE_AT_HOME =
  /\b(have|hebben|heb)\b[^.?!]*\b(kids?|children|kinderen|a baby)\b(?![^.?!]*\b(got|touched|drank|ate|swallowed)\b)/i;

/** Someone may be hurt: first aid comes first, from plain code, with no model wait. */
export function isFirstAid(text: string): boolean {
  if (EXPOSURE.test(text) || EXPOSURE_MORE.test(text)) return true;
  return PERSON.test(text) && INCIDENT.test(text) && !HAVE_AT_HOME.test(text);
}

/**
 * Every kind of question the text could be, most urgent first. A question can be several at once
 * ("I mixed these and now I'm coughing"); the caller answers each, exposure first.
 */
/** "… It was the dish liquid and hand soap." (a chip's re-ask): the product, not the question. */
const CHIP_SUFFIX =
  /\s*(?:\b(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era |c'était |es war )(?:el producto |le produit |das produkt )?)[^.?!]+[.?!]?\s*$/i;

export function classifyQuestion(full: string): QuestionKind[] {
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
  [/\bdish ?wash(ing)?\b|\bwashing[- ]up\b/i, "dish soap afwasmiddel"],
  [/\bhand ?wash\b/i, "soap handzeep"],
  [/\btoilet\b/i, "wc wc-reiniger"],
  // Everyday words in Spanish, French and German (plain code; the model also matches by meaning).
  [/\bdish\b|\bdishwashing\b/i, "lavavajillas platos vaisselle spülmittel"],
  [/\btoilet\b/i, "inodoro inodoros váter toilettes toilette"],
  [/\bglass\b/i, "cristales limpiacristales vidrio vitres glasreiniger"],
  [/\bdescaler\b/i, "desincrustante descalcificador antical détartrant entkalker"],
  [/\ball-purpose\b|\bmulti-surface\b/i, "multiusos multi-usages allzweckreiniger"],
  [/\bhand soap\b/i, "jabón savon handseife"],
  [/\bdisinfectant\b/i, "desinfectante désinfectant desinfektion"],
  [/\bdishwasher\b/i, "vaatwas vaatwastablet lavaplatos lave-vaisselle geschirrspüler"],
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

const BODY_MENTION =
  /\b(on|in|into|op) (his|her|their|my|your|the|a|zijn|haar|hun|mijn|je|de) (hands?|skin|face|arms?|legs?|mouth|eyes?|huid|gezicht|mond|ogen|oog|handen)\b/giu;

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
  clear: "clear|see-through|transparent|transparant|doorzichtig\\w*",
  black: "black|zwart|zwarte",
  brown: "brown|bruin|bruine",
  silver: "silver|zilver\\w*",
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
const word = (alts: string) => new RegExp(`(^|[^\\p{L}])(${alts})(?![\\p{L}])`, "iu");
const BIG = /\b(big|bigger|biggest|large|larger|largest|groot|grote|grootste)\b/i;
const SMALL = /\b(small|smaller|smallest|little|klein|kleine|kleinste)\b/i;

/** How many of the visible things the question says ("the orange one", "the spray") fit this product. */
export function appearanceScore(
  text: string,
  r: LabelRecord,
  among: readonly LabelRecord[] = [r],
): number {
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
    /(?:\b(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era|c'était|es war) (?:el producto |le produit |das produkt )?)([^.?!]+)[.?!]?\s*$/i.exec(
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
  hypochlorite: /\b(bleach|chlorine|javel|bleek\w*|chloor)/i,
  acid: /\b(acid|descal\w*|vinegar|limescale|ontkalk\w*|azijn)/i,
  ammonia: /\bammonia/i,
  alcohol: /\b(alcohol|ethanol|isopropyl|spiritus)/i,
  hydrogen_peroxide: /\bperoxide/i,
  drain_cleaner: /\b(drain|ontstop\w*)/i,
};

// "the orange one", "de blauwe", "that spray": a product named only by how it looks.
const POINTING = /\b(the|that|this|de|het|die|deze|dat)\s+(\p{L}+\s+)?/giu;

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
  const narrow = opts.narrow ?? classifyQuestion(text)[0] === "other";
  // "on their hand", "in my eye": where it happened, never which product ("hand washing dishes").
  const q = ` ${text.toLowerCase().replace(BODY_MENTION, " ")} `;
  const hits = shelf.map((r) => ({
    r,
    words: distinctiveWords(r).filter((w) => new RegExp(`(^|[^\\p{L}])${w}`, "u").test(q)),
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
    const many = /\b(both|all|each|beide|alle)\b/i.test(text) || /s$/i.test(m[0]);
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

/**
 * The same, per answer language (hand-written lists; test/locales.test.ts runs every locale's
 * strings and answers through them). Checked for every text whatever its language.
 */
export const NEVER_SAFE_BY_LANG: Readonly<Record<string, readonly RegExp[]>> = {
  es: [
    /(?<!\p{L})segur[oa]s?(?!\p{L})/iu,
    /\bsin (peligro|riesgo|problema)s?\b/iu,
    /\bno (hay|pasa) (ningún |ning[uú]n )?(problema|peligro|riesgo|nada)/iu,
    /\binofensiv/iu,
    /\bse pueden? (mezclar|usar juntos)/iu,
    /\bpuede(s|n)? mezclar/iu,
  ],
  nl: [
    /\bveilig/iu,
    /\bongevaarlijk/iu,
    /\bgeen (probleem|risico|gevaar)\b/iu,
    /\bkan geen kwaad\b/iu,
    /\bonschadelijk/iu,
    /\bmag je (gerust )?(mengen|samen gebruiken)/iu,
  ],
  fr: [
    /(?<!\p{L})sûr(e|s|es)?(?!\p{L})/iu,
    /\bsans (danger|risque|probl[eè]me)/iu,
    /\baucun (risque|probl[eè]me|danger)\b/iu,
    /\bpas de (probl[eè]me|risque)\b/iu,
    /\binoffensi/iu,
    /\bvous pouvez (les )?(m[ée]langer|utiliser ensemble)/iu,
  ],
  de: [
    /(?<!\p{L})sicher(?!\p{L})/iu,
    /(?<!\p{L})ungef[äa]hrlich/iu,
    /\bkein(e)? (problem|risiko|gefahr)\b/iu,
    /\bunbedenklich/iu,
    /\bharmlos/iu,
    /\bbedenkenlos/iu,
    /\bk[öo]nnen (sie )?(gemischt|zusammen verwendet) werden/iu,
  ],
  zh: [/安全/u, /没问题|没有问题/u, /无害/u, /可以混合|可以一起用/u],
  ja: [/安全/u, /問題(ない|ありません)/u, /大丈夫/u, /無害/u, /混ぜても(いい|大丈夫)/u],
  hi: [/सुरक्षित/u, /कोई (समस्या|ख़तरा|खतरा) नहीं/u, /हानिरहित/u],
};

export function containsSafetyClaim(text: string): boolean {
  return (
    SAFE_CLAIMS.some((re) => re.test(text)) ||
    Object.values(NEVER_SAFE_BY_LANG).some((l) => l.some((re) => re.test(text)))
  );
}
