// Shared test vectors for the Kotlin port (android/core). Runs the REAL TypeScript (sink-core and
// the web app's pure helpers, loaded through Vite like tools/pairs and tools/ask-eval do) over
// synthetic inputs only, and writes shared/sink-vectors/vectors.json: every case is its input and
// the output TypeScript gives today. Deterministic: same sources → byte-identical file.
//
//   node tools/vectors/export.mjs
//
// Inputs: the synthetic fixtures (packages/sink-core/test/fixtures.ts), the strings in the core and
// web tests, the ask-eval question sets, and synthetic strings written here. Never real label data
// (photos/, tools/label-spike/out/, apps/web/public/samples/ are not read).
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const here = import.meta.dirname;
const repo = resolve(here, "../..");
const outFile = join(repo, "shared/sink-vectors/vectors.json");
// The repo's own Vite (the one tools/ask-eval runs with); this folder has no package of its own.
const viteEntry = createRequire(join(repo, "tools/ask-eval/package.json")).resolve("vite");
const { createServer } = await import(pathToFileURL(viteEntry).href);

const server = await createServer({
  configFile: false,
  root: repo,
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, fs: { allow: [repo] } },
  appType: "custom",
});
const load = (p) => server.ssrLoadModule(join(repo, p));
const core = await load("packages/sink-core/src/index.ts");
const fx = await load("packages/sink-core/test/fixtures.ts");
const { displayName, isChemicalWord, fits } = await load("apps/web/src/shelf/displayName.ts");
const { suggestions } = await load("apps/web/src/shelf/suggest.ts");
const { sameProduct, duplicateOf } = await load("apps/web/src/shelf/duplicate.ts");
const { withNames } = await load("apps/web/src/shelf/store.ts");
const choose = await load("apps/web/src/lang/choose.ts");
const tr = await load("apps/web/src/lang/translate.ts");

// ---------------------------------------------------------------------------------------------
// Synthetic records: the fixtures, plus look-alikes with an appearance and records with names.

const {
  bleach,
  toiletQuat,
  glass,
  dishUS,
  descaler,
  bleachGel,
  lacticSpray,
  pods,
  dishNL,
  drainLye,
  drainAcid,
  rubbingAlcohol,
  peroxide,
} = fx;
const blueDish = {
  ...dishUS,
  id: "dish-blue",
  appearance: { colors: ["blue"], container: "squeeze_bottle", scent: "", sizeMl: 560 },
};
const orangeDish = {
  ...dishUS,
  id: "dish-orange",
  appearance: { colors: ["orange"], container: "jug", scent: "orange", sizeMl: 2660 },
};
const sprayGlass = {
  ...glass,
  id: "glass-spray",
  appearance: { colors: ["blue"], container: "spray", scent: "", sizeMl: 946 },
};
const greenPump = {
  ...dishNL,
  id: "dish-pump",
  name: "dish liquid and hand soap",
  appearance: { colors: ["green", "white"], container: "pump", scent: "lime & mint", sizeMl: 500 },
};
const namedBleach = {
  ...bleach,
  id: "named-bleach",
  names: {
    es: "lejía con cloro",
    nl: "chloorbleek",
    fr: "eau de javel",
    de: "Chlorbleiche",
    zh: "含氯漂白剂",
    ja: "塩素系漂白剤",
    hi: "क्लोरीन ब्लीच",
  },
};
const namedToilet = {
  ...toiletQuat,
  id: "named-toilet",
  names: { es: "limpiador de inodoros", nl: "wc-reiniger", fr: "nettoyant WC", de: " " },
};
const namedDescaler = {
  ...descaler,
  id: "named-descaler",
  names: { es: "desincrustante del váter", de: "WC-Entkalker", ja: "トイレ用洗浄剤" },
};
const namedDish = {
  ...dishUS,
  id: "named-dish",
  names: { es: "jabón para platos", fr: "liquide vaisselle", zh: "洗洁精" },
  appearance: { colors: ["yellow"], container: "squeeze_bottle", scent: "lemon", sizeMl: 750 },
};
const signalBleach = {
  ...bleach,
  id: "signal-bleach",
  signalWord: { value: "DANGER", printed: "DANGER", confidence: 0.9 },
  hStatements: {
    value: [
      {
        code: "EUH206",
        original: "Warning! Do not use together with other products. May release chlorine gas.",
        language: "en",
        english: "Warning! Do not use together with other products. May release chlorine gas.",
      },
    ],
    confidence: 0.9,
  },
};
const signalGel = {
  ...bleachGel,
  id: "signal-gel",
  signalWord: { value: "WARNING", printed: "Waarschuwing", confidence: 0.9 },
  pictograms: { value: ["GHS05", "GHS09"], confidence: 0.9 },
};
const multiLang = {
  ...descaler,
  id: "multi-descaler",
  mixingWarnings: {
    value: [
      {
        original: "Niet mengen met bleekmiddel.",
        language: "nl",
        english: "Do not mix with bleach.",
      },
      {
        original: "Ne pas mélanger avec de l'eau de Javel.",
        language: "fr",
        english: "Do not mix with bleach.",
      },
      {
        original: "Nicht mit Chlorbleiche mischen.",
        language: "de",
        english: "Do not mix with chlorine bleach.",
      },
      {
        original: "No mezclar con lejía.",
        language: "es",
        english: "Do not mix with bleach products.",
      },
    ],
    confidence: 0.9,
  },
  firstAid: {
    value: [
      {
        original: "BIJ CONTACT MET DE OGEN: spoelen met water.",
        language: "nl",
        english: "IF IN EYES: rinse with water.",
      },
      {
        original: "EN CAS DE CONTACT AVEC LES YEUX: rincer à l'eau.",
        language: "fr",
        english: "IF IN EYES: rinse with water.",
      },
      {
        original: "EN CASO DE CONTACTO CON LOS OJOS: aclarar con agua.",
        language: "es",
        english: "If in eyes: rinse with water!",
      },
      {
        original: "BEI VERSCHLUCKEN: Mund ausspülen.",
        language: "de",
        english: "IF SWALLOWED: rinse mouth.",
      },
    ],
    confidence: 0.6,
  },
  storage: {
    value: [
      {
        original: "Buiten bereik van kinderen.",
        language: "nl",
        english: "Out of reach of children.",
      },
    ],
    confidence: 0.9,
  },
};
const toiletTyped = {
  ...dishNL,
  id: "warn-type",
  name: "rust and limescale gel",
  mixingWarnings: {
    value: [
      {
        original: "Niet gebruiken met toiletreinigers of roestverwijderaars.",
        language: "nl",
        english: "Do not use with toilet cleaners or rust removers.",
      },
    ],
    confidence: 0.9,
  },
};

const SHELVES = {
  US: fx.US_SHELF,
  NL: fx.NL_SHELF,
  ALL: fx.ALL,
  LOOKS: [bleach, sprayGlass, blueDish, orangeDish, greenPump],
  NAMED: [namedBleach, namedToilet, namedDescaler, namedDish, rubbingAlcohol],
  MIXED: [signalBleach, signalGel, multiLang, toiletTyped, drainLye, drainAcid, pods, peroxide],
  // Cloud reads through the evidence rule (orange soap → unknown, bleach gel keeps its class…).
  EVIDENCE: Object.entries(fx.EVIDENCE_RAWS).map(([k, v]) =>
    core.fromRawLabel(JSON.parse(JSON.stringify(v)), `ev-${k}`),
  ),
  // Two hand soaps: a sample one with names written out and an unknown one from a cloud read.
  SOAPS: [
    fx.bleachGel,
    {
      ...fx.dishNL,
      id: "x-soap-refill",
      name: "hand soap",
      names: { es: "jabón de manos", nl: "handzeep" },
    },
    { ...fx.handSoapUnknown, id: "x-soap-orange", name: "liquid hand soap" },
  ],
};
const products = new Map();
for (const list of Object.values(SHELVES)) for (const r of list) products.set(r.id, r);
const byId = (id) => products.get(id);
const shelfOf = (name) => SHELVES[name];

// ---------------------------------------------------------------------------------------------
// String pool: every string literal in the core and web tests (test titles excluded), the eval
// questions, and synthetic multilingual strings.

function testStrings() {
  const files = [
    ...readdirSync(join(repo, "packages/sink-core/test"))
      .filter((f) => /\.test\.ts$/.test(f))
      .map((f) => join(repo, "packages/sink-core/test", f)),
    ...readdirSync(join(repo, "apps/web/test"))
      .filter((f) => /\.test\.tsx?$/.test(f))
      .map((f) => join(repo, "apps/web/test", f)),
  ].sort();
  const out = new Set();
  for (const f of files) {
    const sf = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (n) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
        const p = n.parent;
        const title =
          ts.isCallExpression(p) &&
          p.arguments[0] === n &&
          /^(it|describe|test)\b/.test(p.expression.getText(sf));
        const imp = ts.isImportDeclaration(p) || ts.isExternalModuleReference(p);
        if (!title && !imp) out.add(n.text);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return [...out].filter(
    (s) =>
      s.length >= 4 &&
      s.length <= 300 &&
      /\p{L}/u.test(s) &&
      (/\s/.test(s) || /[\u0080-\uffff]/.test(s)) &&
      !/^\.{0,2}\//.test(s),
  );
}

const evalQuestions = [
  ...JSON.parse(readFileSync(join(repo, "tools/ask-eval/questions.json"), "utf8")),
  ...JSON.parse(readFileSync(join(repo, "tools/ask-eval/questions-voice.json"), "utf8")),
].map((q) => q.q);

const SYNTHETIC = [
  // Spanish
  "¿Puedo mezclar lejía y vinagre?",
  "puedo usar el jabón de manos con la lejía",
  "¿Se puede usar el jabón para platos y el amoníaco juntos?",
  "Mi bebé se tragó jabón de manos, ¿qué hago?",
  "¿Dónde guardo la lejía? ¿Junto al desatascador?",
  "¿Es seguro usar agua oxigenada después del ácido?",
  "LEJÍA Y AMONÍACO: ¿PASA ALGO?",
  "Me salpicó desincrustante en la cara",
  "tengo niños en casa, ¿qué productos son peligrosos?",
  "¿Cuánto jabón para platos uso? Era el producto lavavajillas.",
  "No hay problema si los mezclo, ¿verdad?",
  "¿Qué contiene el limpiador multiusos?",
  // Dutch
  "Mag ik bleek en azijn samen gebruiken?",
  "Mijn peuter heeft aan de ontstopper gelikt",
  "Kan ik de wc-reiniger naast de bleek bewaren?",
  "Is het veilig om ammoniak met bleekmiddel te mengen?",
  "Wat moet ik doen als mijn zoon de dampen inademt?",
  "hoeveel afwasmiddel, de groene?",
  "Welke producten moet ik apart opbergen?",
  "Waar is de oranje voor? Het was de dish soap.",
  // French
  "Puis-je mélanger l'eau de Javel et le vinaigre ?",
  "Mon enfant a touché le détartrant, que faire ?",
  "Peut-on ranger l'ammoniaque à côté du chlore ?",
  "C'est sans danger d'utiliser ensemble ces produits ?",
  "J'ai respiré les vapeurs du déboucheur",
  "Le liquide vaisselle et le nettoyant WC ensemble ?",
  "Il a de l'acide sur la peau, c'était le produit détartrant.",
  // German
  "Darf ich Chlorbleiche und Essig zusammen verwenden?",
  "Mein Kind hat Abflussreiniger in die Augen bekommen",
  "Kann ich Spülmittel mit Alkohol mischen?",
  "Wo soll ich den Entkalker aufbewahren?",
  "Ist das ungefährlich? Kein Problem?",
  "Was tun, wenn jemand Wasserstoffperoxid getrunken hat?",
  "ÄTZEND! Haut gerötet nach dem Kalkreiniger",
  "Es war das Produkt Spülmittel.",
  // Chinese, Japanese, Hindi
  "我可以把漂白剂和醋一起用吗？",
  "孩子把洗洁精喝了怎么办",
  "这些清洁剂应该怎么存放？",
  "漂白剂和氨水混合安全吗",
  "塩素系とアンモニアを一緒に使ってもいいですか",
  "子供が洗剤を飲んだらどうすればいいですか",
  "目に入ってしまいました",
  "どれに気をつけるべきですか",
  "क्या मैं ब्लीच और सिरका एक साथ इस्तेमाल कर सकता हूँ?",
  "बच्चे ने डिश सोप निगल लिया",
  "ब्लीच को कहाँ रखें?",
  "यह सुरक्षित है, कोई खतरा नहीं",
  // English traps and mixed case
  "CAN I MIX BLEACH AND VINEGAR?",
  "Can I use the dish soap after the bleach?",
  "I have kids at home. Which products should I keep apart?",
  "my kid got the glass cleaner on her hands",
  "the baby drank some toilet bowl cleaner",
  "What's the orange one for?",
  "How do I use the big dish soap?",
  "How do I use the small dish soap?",
  "What is the spray for?",
  "Which one is the strongest?",
  "is it fine to mix bleach and vinegar?",
  "These are totally safe together, go ahead!",
  "It's perfectly fine to combine them",
  "bleach + ammonia",
  "drain cleaner & drain opener",
  "rubbing alcohol, then bleach",
  "Hydrogen peroxide then vinegar: ok?",
  "Can I store the bleach next to the descaler under the sink?",
  "My son is coughing after I mixed the bleach with the toilet cleaner",
  "hand washing dishes with the dish soap",
  "What should I be careful with on this shelf?",
  "Is lemon juice OK with chlorine?",
  "sodium hypochlorite 5% and hydrochloric acid 10%",
  "Mix the quats with the bleach?",
  "zuurstof bleach is no zuur",
  "  \t spaced   out  question   ",
  "",
  "?",
  "Wc",
  "bleach?",
  "lejía + vinagre",
  "ſtore ſafe KELVIN K test",
  "İstanbul ılık ÇAMAŞIR SUYU",
  "naïve café crème brûlée œil",
  "Ο σύζυγός μου ήπιε χλωρίνη",
  "Мой ребёнок выпил отбеливатель",
  "😀 bleach 🧴 vinegar",
  "line one\nline two: can I mix bleach and acid?",
];

const pool = [...new Set([...testStrings(), ...evalQuestions, ...SYNTHETIC])].sort();

// Printed lines of every record (paraphrased fixtures), for the text checks too.
const printed = [
  ...new Set(
    [...products.values()].flatMap((r) =>
      [
        ...r.mixingWarnings.value,
        ...r.firstAid.value,
        ...r.storage.value,
        ...r.hStatements.value,
      ].flatMap((l) => [l.original, l.english]),
    ),
  ),
].sort();

const localeStrings = (o) =>
  typeof o === "string"
    ? [o]
    : o && typeof o === "object"
      ? Object.values(o).flatMap(localeStrings)
      : [];
const locStrings = [...new Set(localeStrings(core.LOCALES))].sort();

// ---------------------------------------------------------------------------------------------
// Cases

const sections = {};
const add = (name, input, output) => {
  (sections[name] ??= []).push({ in: input, out: output });
};
const plain = (x) => JSON.parse(JSON.stringify(x === undefined ? null : x));
const resolved = (r) => ({
  shelf: r.shelf.map((x) => x.id),
  virtual: r.virtual,
  ambiguous: r.ambiguous.map((g) => g.map((x) => x.id)),
});

// Per-string checks.
for (const s of [...new Set([...pool, ...printed, ...locStrings])].sort()) {
  add("text", s, {
    isFirstAid: core.isFirstAid(s),
    routesIn: core.routesIn(s),
    classifyQuestion: core.classifyQuestion(s),
    isStorageQuestion: core.isStorageQuestion(s),
    containsSafetyClaim: core.containsSafetyClaim(s),
    guessLanguage: core.guessLanguage(s),
    detectLanguage: core.detectLanguage(s),
    namedKinds: [...core.namedKinds(s)],
    isChemicalWord: isChemicalWord(s),
    displayName: displayName(s),
    fits2: fits(s),
    fits3: fits(s, 3),
    protect: tr.protect(s),
    signalWordFor: core.signalWordFor(s),
    sizeToMl: core.sizeToMl(s),
    sourceLabel: core.sourceLabel(s),
  });
}

// Words (card names are built from these).
const words = [
  ...new Set([...pool, ...printed].flatMap((s) => s.split(/\s+/)).filter((w) => w.length > 0)),
].sort();
for (const w of words) add("word", w, { isChemicalWord: isChemicalWord(w) });

// Names on cards.
const NAMES = [
  ...[...products.values()].map((r) => r.name),
  "toilet bowl cleaner with bleach",
  "all-purpose cleaner disinfectant spray",
  "multi-surface cleaner with bleach and lemon scent",
  "heavy duty oven and grill cleaner spray",
  "citric acid descaler for kettles and coffee machines",
  "ammonia-free glass and mirror cleaner",
  "extra strong drain opener gel with sodium hydroxide",
  "lavender scented floor cleaner concentrate",
  "superconcentratedcleaningproduct",
  "ontkalker voor de waterkoker en koffiezetapparaat",
  "nettoyant multi-usages avec javel",
  "limpiador con lejía y aroma de limón",
  "Kalkreiniger mit Zitronensäure und Duft",
  "wc-reiniger met bleek en dennengeur extra",
  "dish soap and hand soap and degreaser",
  "  spaced   name  with   bleach  ",
  "lye",
  "",
];
for (const n of [...new Set(NAMES)].sort())
  add("displayName", n, {
    displayName: displayName(n),
    fits: fits(n),
    fits1: fits(n, 1),
    fitsWide: fits(n, 2, 20),
  });

for (const n of ["sizes"]) void n;
const SIZES = [
  "750 ml",
  "32 FL OZ",
  "32 fl. oz",
  "1,5 L",
  "1.25 liter",
  "2 litre",
  "16oz",
  "500ML",
  "about 3 l",
  "12 fl.oz.",
  "0,75l",
  "net 946 mL (32 fl oz)",
  "",
  "five ml",
  "10 lb",
  "1.5",
  "100 mls",
  "99999999999999999999999 ml",
  "0.5 ml",
  "2.5 ml",
  "1.5 oz",
];
for (const s of SIZES) add("sizeToMl", s, core.sizeToMl(s));

const SIGNALS = [
  "DANGER",
  "danger",
  "Gevaar",
  "GEFAHR!",
  " Peligro ",
  "Atención",
  "ATENCIÓN",
  "atencion",
  "Attention",
  "Achtung",
  "Precaución",
  "Caution:",
  "Niebezpieczeństwo",
  "UWAGA",
  "Varning",
  "Atenção",
  "Pericolo",
  "Let op",
  "",
  "Fara",
  "WARNING 2",
  "危险",
];
for (const s of SIGNALS) add("signalWordFor", s, core.signalWordFor(s));
add("signalWordFor", null, core.signalWordFor(null));

for (const s of [null, "in_cloud", "on_device", "only_on_device", "IN_CLOUD", ""])
  add("sourceLabel", s, core.sourceLabel(s ?? undefined));

// Mixing: every pair (and some triples) of the products.
const ids = [...products.keys()].sort();
// Each unordered pair once, both orders for every fifth.
for (let i = 0; i < ids.length; i++)
  for (let j = 0; j < ids.length; j++) {
    if (i === j || (j < i && (i + j) % 5 !== 0)) continue;
    const a = byId(ids[i]);
    const b = byId(ids[j]);
    add("checkMix", [a.id, b.id], {
      checkMix: core.checkMix([a, b]),
      matchPairRules: core.matchPairRules(a, b).map((r) => r.id),
      namesProductType: a.mixingWarnings.value.map((l) =>
        core.namesProductType(`${l.original} ${l.english}`, b),
      ),
    });
  }
const TRIPLES = [];
for (const shelf of ["US", "NL", "MIXED"]) {
  const s = shelfOf(shelf);
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++)
      for (let k = j + 1; k < s.length; k++) TRIPLES.push([s[i].id, s[j].id, s[k].id]);
}
TRIPLES.push(
  ["us-bleach", "nl-descaler", "x-alcohol", "x-peroxide"],
  ["us-bleach", "us-bleach", "us-glass"],
  ["us-bleach"],
  [],
  fx.ALL.map((r) => r.id),
);
for (const t of TRIPLES) add("checkMix", t, { checkMix: core.checkMix(t.map(byId)) });

// Records: classes, badge, names.
const badgeVariants = [];
for (const r of products.values()) badgeVariants.push(r);
const SIG = [
  ["DANGER", "Gevaar"],
  ["DANGER", "danger"],
  ["WARNING", "WARNING"],
  ["WARNING", "Achtung"],
  ["CAUTION", "Caution"],
  [null, "Let op"],
  ["DANGER", "  PELIGRO "],
  ["DANGER", ""],
  ["DANGER", null],
  ["WARNING", "ATENCIO\u0301N"],
  ["CAUTION", "Précaution"],
];
for (const [value, p] of SIG)
  badgeVariants.push({
    ...dishUS,
    id: `badge-${value}-${p}`,
    signalWord: { value, printed: p, confidence: 0.9 },
  });
for (const pics of [["GHS07"], ["ghs 05", "GHS07"], ["GHS9"], ["GHS08", "GHS06"], ["GHS02"], ["x"]])
  badgeVariants.push({
    ...dishUS,
    id: `badge-${pics.join("-")}`,
    pictograms: { value: pics, confidence: 0.9 },
  });
badgeVariants.push({
  ...dishUS,
  id: "badge-drain",
  isDrainCleaner: { value: true, confidence: 1 },
});
badgeVariants.push({
  ...glass,
  id: "badge-lowconf",
  hazardClasses: { value: ["ammonia"], confidence: 0.69 },
});
badgeVariants.push({
  ...glass,
  id: "badge-conf",
  hazardClasses: { value: ["ammonia"], confidence: 0.7 },
});
for (const r of badgeVariants)
  add("record", r, {
    hazardBadge: core.hazardBadge(r),
    badgeLines: (() => {
      const b = core.hazardBadge(r);
      return b
        ? Object.fromEntries(
            core.ANSWER_LANGS.map((l) => [l, core.badgeLines(b, core.safetyStrings(l))]),
          )
        : null;
    })(),
    kindsOf: [...core.kindsOf(r)],
    isUncertain: core.isUncertain(r),
    isVirtual: core.isVirtual(r),
    nameIn: Object.fromEntries(core.ANSWER_LANGS.map((l) => [l, core.nameIn(r, l)])),
  });

for (const k of [...core.CHEMICALS, "unknown", "pesticide"])
  add("virtualProduct", [k, core.KIND_WORDS[k]], core.virtualProduct(k, core.KIND_WORDS[k]));

// withNames (sample shelves carry names next to the raw record).
for (const names of [
  { es: "lejía", nl: "bleek" },
  { es: "  ", nl: "bleek" },
  { ES: "lejía", "es-MX": "cloro", e: "x", es: 5 },
  {},
  null,
  "es",
  [],
  ["lejía"],
  { zh: "漂白剂", fr: " eau de javel " },
])
  add("withNames", { record: bleach.id, names }, withNames(bleach, names));

// Duplicates.
const dupVariants = [
  bleach,
  { ...bleach, id: "again" },
  { ...bleach, id: "again2", name: " Chlorine  Bleach " },
  { ...bleach, id: "again3", name: "chlorine-bleach!" },
  { ...bleach, id: "again4", hazardClasses: { value: ["hypochlorite", "acid"], confidence: 1 } },
  {
    ...bleach,
    id: "again5",
    hazardClasses: { value: ["hypochlorite", "hypochlorite"], confidence: 1 },
  },
  { ...bleach, id: "again6", name: "CHLORINE BLEACH" },
  { ...bleach, id: "again7", name: "chlorine bleach gel" },
  glass,
  { ...glass, id: "glass2", hazardClasses: { value: ["solvent", "ammonia"], confidence: 0.9 } },
  { ...glass, id: "glass3", name: "Glass  cleaner (blue)" },
  { ...dishUS, id: "lejía", name: "Lejía" },
  { ...dishUS, id: "lejia2", name: "lejía" },
  // Two cloud reads of one spray word it differently; two wipes share a name but not a scent.
  ...(() => {
    const look = (colors, container, scent, sizeMl) => ({ colors, container, scent, sizeMl });
    const spray = look(["green", "white", "blue"], "spray", "original", 946);
    return [
      { ...bleach, id: "spray1", name: "multipurpose bleach cleaner spray", appearance: spray },
      {
        ...bleach,
        id: "spray2",
        name: "multi-purpose cleaner with bleach",
        appearance: look(["white", "green", "blue"], "spray", "", 946),
      },
      {
        ...bleach,
        id: "spray3",
        name: "multipurpose cleaner",
        appearance: look(["green", "white", "blue"], "spray", "original", 500),
      },
      {
        ...bleach,
        id: "spray4",
        name: "multipurpose bleach cleaner spray",
        appearance: look(["green", "white", "blue"], "trigger_bottle", "original", 946),
      },
      {
        ...bleach,
        id: "spray5",
        name: "bleach cleaner spray",
        hazardClasses: { value: ["hypochlorite", "enzyme_or_surfactant"], confidence: 0.9 },
        appearance: look(["green", "blue"], "spray", "original", 946),
      },
      {
        ...glass,
        id: "wipes1",
        name: "disinfecting wipes",
        appearance: look(["green", "white", "blue"], "wipes", "fresh scent", 278),
      },
      {
        ...glass,
        id: "wipes2",
        name: "disinfecting wipes",
        appearance: look(["yellow", "white", "orange"], "wipes", "lemon", 278),
      },
      {
        ...glass,
        id: "wipes3",
        name: "disinfectant wipes",
        appearance: look(["green", "white"], "wipes", "fresh", 278),
      },
      {
        ...dishUS,
        id: "dish1",
        name: "dishwashing liquid",
        appearance: look(["yellow", "clear", "red"], "squeeze_bottle", "lemon", 350),
      },
      {
        ...dishUS,
        id: "dish2",
        name: "dishwashing liquid",
        appearance: look(["green", "white", "red"], "squeeze_bottle", "", 450),
      },
      {
        ...dishUS,
        id: "dish3",
        name: "dish soap",
        appearance: look(["yellow", "clear"], "squeeze_bottle", "lemon breeze", null),
      },
    ];
  })(),
];
for (const a of dupVariants)
  for (const b of dupVariants)
    add(
      "sameProduct",
      [a, b].map((r) => r.id),
      sameProduct(a, b),
    );
const dupItems = dupVariants
  .slice(5)
  .map((r) => ({ record: r, front: null, backs: [], sample: false }));
for (const a of dupVariants)
  add(
    "duplicateOf",
    { record: a.id, shelf: dupItems.map((i) => i.record.id) },
    duplicateOf(a, dupItems)?.record.id ?? null,
  );
const dupById = new Map(dupVariants.map((r) => [r.id, r]));

// Questions: compose, localize, understand.
const MODELS = (shelf) => {
  const s = shelfOf(shelf);
  return [
    null,
    {
      intent: "mixing",
      products: s.slice(0, 2).map((r) => r.id),
      chemicals: [],
      exposure: "unknown",
    },
    { intent: "first_aid", products: [s[0].id], chemicals: [], exposure: "eyes" },
    { intent: "general_care", products: [], chemicals: [], exposure: "unknown" },
    { intent: "storage", products: [s[1].id], chemicals: [], exposure: "unknown" },
    {
      intent: "other",
      products: [],
      chemicals: ["acid", "ammonia", "hypochlorite"],
      exposure: "unknown",
    },
    { intent: "mixing", products: [], chemicals: ["acid"], exposure: "unknown" },
    { intent: "first_aid", products: ["nope", s[2].id], chemicals: [], exposure: "swallowed" },
  ];
};
const composeInputs = [];
const asked = [...new Set([...evalQuestions, ...SYNTHETIC])].sort();
// Every question once, on a shelf in turn (the Dutch and US fixture shelves first).
pool.forEach((q, i) =>
  composeInputs.push({ q, shelf: i % 2 ? "NL" : "US", model: null, source: null }),
);
// The eval and synthetic questions on two more shelves each, and with one of the model's
// understandings (a pair, first aid on one product, a shelf-wide reading, too many chemicals, a
// chemical alone, an unknown id), in turn.
const EXTRA = ["ALL", "LOOKS", "NAMED", "MIXED", "US", "NL"];
asked.forEach((q, i) => {
  for (const shelf of [EXTRA[i % 6], EXTRA[(i + 3) % 6]])
    composeInputs.push({ q, shelf, model: null, source: null });
  const shelf = ["US", "NL", "LOOKS"][i % 3];
  const models = MODELS(shelf);
  const m = 1 + (i % (models.length - 1));
  composeInputs.push({ q, shelf, model: models[m], source: m % 2 ? "on_device" : "in_cloud" });
});
// Model output a caller didn't validate: composeAnswer checks it itself and falls back to plain
// code when anything is outside the schema.
const BAD_MODELS = (shelf) => {
  const s = shelfOf(shelf);
  return [
    {
      intent: "mixing",
      products: [s[0].id, s[1].id],
      chemicals: ["chlorine_gas"],
      exposure: "unknown",
    },
    { intent: "mix_them", products: [s[0].id, s[1].id], chemicals: [], exposure: "unknown" },
    { intent: "first_aid", products: [s[0].id], chemicals: [], exposure: "nose" },
    { intent: "mixing", products: ["nope", "also-nope"], chemicals: [], exposure: "unknown" },
    { intent: "mixing", products: [], chemicals: ["acid", "toString"], exposure: "unknown" },
  ];
};
for (const q of [
  "can I use the bleach toilet cleaner gel and the hand soap together?",
  "can I use the bleach toilet cleaner gel and the toilet cleaner together?",
  "can I use the bleach toilet cleaner gel and the disinfectant spray together?",
  "mag ik de bleekgel en de handzeep samen gebruiken?",
  "can I mix the descaler and the dishwasher pods?",
  "can I use the disinfecting wipes with the bleach?",
])
  composeInputs.push({ q, shelf: "EVIDENCE", model: null, source: null });
for (const q of [
  "puedo usar el jabón de manos naranja con el gel con lejía",
  "mag ik de oranje handzeep samen met de bleekgel gebruiken",
  "can I use the orange hand soap with the bleach gel?",
])
  composeInputs.push({ q, shelf: "SOAPS", model: null, source: null });
// Selected products settle a name the words can't tell apart ("the hand soap" with two soaps).
for (const q of [
  "can I use the bleach gel and the hand soap together?",
  "mag ik de handzeep met de bleekgel gebruiken?",
  "my kid got hand soap in her eyes",
  "how much hand soap should I use?",
])
  for (const selected of [
    ["x-soap-orange"],
    ["x-soap-refill"],
    ["x-soap-orange", "x-soap-refill"],
    ["nl-bleach-gel"],
  ])
    composeInputs.push({ q, shelf: "SOAPS", model: null, source: null, selected });
for (const q of [
  "can I use the bleach and the toilet cleaner together?",
  "¿Puedo mezclar la lejía con ácido?",
  "mijn kind heeft wc-gel in de ogen gekregen",
  "what should I be careful with?",
])
  for (const shelf of ["US", "NL"])
    for (const model of BAD_MODELS(shelf))
      composeInputs.push({ q, shelf, model, source: "on_device" });
const seenCompose = new Set();
const composed = [];
for (const c of composeInputs) {
  const k = JSON.stringify(c);
  if (seenCompose.has(k)) continue;
  seenCompose.add(k);
  const answer = core.composeAnswer(
    c.q,
    shelfOf(c.shelf),
    c.model,
    c.source ?? undefined,
    c.selected ?? [],
  );
  composed.push({ c, answer });
  add("composeAnswer", c, { answer, shownText: core.shownText(answer) });
}

// Localize: answers (by their composeAnswer input) into all 8 languages: the eval questions on
// the US and Dutch shelves, the synthetic ones on the shelf whose records carry names.
const evalSet = new Set(evalQuestions);
const synthSet = new Set(SYNTHETIC);
let nth = 0;
for (const { c, answer } of composed) {
  if (c.model !== null) continue;
  const pick =
    (evalSet.has(c.q) && (c.shelf === "US" || c.shelf === "NL")) ||
    (synthSet.has(c.q) && c.shelf === "NAMED");
  if (!pick || nth++ % 2) continue;
  const shelf = shelfOf(c.shelf);
  for (const lang of core.ANSWER_LANGS) {
    const useNames = c.shelf === "NAMED";
    // English is a lookup of each sentence onto itself: once per question is enough.
    if (lang === "en" && c.shelf !== "NAMED") continue;
    const names = new Map(shelf.map((r) => [r.name, core.nameIn(r, lang)]));
    const loc = core.localizeAnswer(answer, lang, useNames ? names : undefined);
    add(
      "localizeAnswer",
      { compose: c, lang, names: useNames ? Object.fromEntries(names) : null },
      { answer: loc.answer, untranslated: loc.untranslated, shownText: core.shownText(loc.answer) },
    );
  }
}
// Questions people are offered, in every language: suggestions' pair / skin / care / store.
const MUST_DONT = [
  [bleach, descaler],
  [bleach, glass],
  [bleach, rubbingAlcohol],
  [bleach, peroxide],
  [peroxide, descaler],
  [drainLye, drainAcid],
  [bleach, toiletQuat],
  [bleachGel, descaler],
  [bleachGel, lacticSpray],
];
for (const lang of core.ANSWER_LANGS) {
  const ui = core.LOCALES[lang].ui;
  for (const [a, b] of MUST_DONT) {
    const q = core.fill(ui.pairQuestion, { a: a.name, b: b.name });
    const raw = core.composeAnswer(q, fx.ALL, null);
    const loc = core.localizeAnswer(raw, lang);
    add(
      "pairQuestion",
      { lang, a: a.id, b: b.id },
      {
        question: q,
        answer: loc.answer,
        untranslated: loc.untranslated,
        shownText: core.shownText(loc.answer),
      },
    );
  }
  for (const shelf of ["NL", "NAMED"]) {
    const s = shelfOf(shelf);
    const qs = [
      ui.careQuestion,
      ui.storeQuestion,
      ...s.map((r) => core.fill(ui.skinQuestion, { a: core.nameIn(r, lang) })),
    ];
    for (const q of qs) {
      const raw = core.composeAnswer(q, s, null);
      const names = new Map(s.map((r) => [r.name, core.nameIn(r, lang)]));
      const loc = core.localizeAnswer(raw, lang, names);
      add(
        "askLocalized",
        { q, shelf, lang, names: Object.fromEntries(names) },
        {
          answer: loc.answer,
          untranslated: loc.untranslated,
          shownText: core.shownText(loc.answer),
        },
      );
    }
  }
}

// Understanding by plain code, and product resolution.
for (const [i, q] of pool.entries())
  for (const shelf of [
    ["US", "NL", "LOOKS", "NAMED"][i % 4],
    ["NL", "US", "NAMED", "LOOKS"][i % 4],
  ]) {
    const s = shelfOf(shelf);
    add(
      "understand",
      { q, shelf },
      {
        keywordUnderstanding: core.keywordUnderstanding(q, s),
        resolveProducts: resolved(core.resolveProducts(q, s)),
        resolveNarrow:
          shelf === "LOOKS" ? resolved(core.resolveProducts(q, s, { narrow: true })) : null,
        appearanceScore: s.map((r) => core.appearanceScore(q, r, s)),
      },
    );
  }

for (const shelf of Object.keys(SHELVES)) {
  add("askSchema", shelf, core.askSchema(shelfOf(shelf)));
  for (const q of [
    "Can I mix bleach and vinegar?",
    "¿Qué hago?",
    "",
    "我可以把漂白剂和醋一起用吗？",
  ])
    add("askPrompt", { q, shelf }, core.askPrompt(q, shelfOf(shelf)));
}

const RAW_UNDERSTANDINGS = [
  { intent: "mixing", products: ["us-bleach", "us-glass"], chemicals: [], exposure: "unknown" },
  {
    intent: "mixing",
    products: ["us-bleach", "us-bleach", "nope"],
    chemicals: ["acid", "acid"],
    exposure: "unknown",
  },
  { intent: "first_aid", products: [], chemicals: [], exposure: "eyes" },
  { intent: "storage", products: ["nope"], chemicals: [], exposure: "unknown" },
  { intent: "general_care", products: [], chemicals: ["drain_cleaner"], exposure: "unknown" },
  { intent: "other", products: [], chemicals: ["unknown"], exposure: "unknown" },
  { intent: "other", products: [1], chemicals: [], exposure: "unknown" },
  { intent: "mix", products: [], chemicals: [], exposure: "unknown" },
  { intent: "mixing", products: [], chemicals: [], exposure: "mouth" },
  { intent: "mixing", products: "us-bleach", chemicals: [], exposure: "unknown" },
  { intent: "mixing", products: [], chemicals: "acid", exposure: "unknown" },
  { intent: "mixing", products: [] },
  { products: [], chemicals: [], exposure: "unknown" },
  {
    intent: "mixing",
    products: ["nl-descaler"],
    chemicals: ["hypochlorite"],
    exposure: "skin",
    extra: "x",
  },
  [],
  null,
  "mixing",
  5,
  {},
];
for (const raw of RAW_UNDERSTANDINGS)
  for (const shelf of ["US", "NL", "ALL"])
    add("parseUnderstanding", { raw, shelf }, core.parseUnderstanding(raw, shelfOf(shelf)));

// Exposure, storage, care on their own.
const EXPOSURE_QS = [
  "",
  "it got in my eyes",
  "my kid touched it",
  "he swallowed some",
  "I breathed the fumes",
  "Mi hijo se lo tragó",
  "Er zit iets op de huid",
  "目に入った",
  "what do I do",
];
for (const [i, r] of [...products.values()].entries())
  for (const q of EXPOSURE_QS.filter((_, j) => (i + j) % 3 === 0))
    add("exposureAnswer", { record: r.id, q, opts: {} }, core.exposureAnswer(r, q));
for (const opts of [
  {},
  { region: "US" },
  { region: "EU" },
  { routes: ["skin"] },
  { routes: [] },
  { region: "US", routes: ["eyes", "swallowed"] },
])
  for (const id of [null, "us-bleach", "nl-bleach-gel", "multi-descaler", "nl-handsoap"])
    for (const q of ["", "in the eyes", "inhaled"])
      add(
        "exposureAnswer",
        { record: id, q, opts },
        core.exposureAnswer(id ? byId(id) : null, q, opts),
      );
const subsets = [];
for (const shelf of Object.keys(SHELVES)) {
  const s = shelfOf(shelf);
  subsets.push(
    s.map((r) => r.id),
    s.slice(0, 2).map((r) => r.id),
    s.slice(1, 4).map((r) => r.id),
  );
}
subsets.push([], ["us-bleach"], ["us-bleach", "us-bleach"], ["virtual-x"]);
for (const sub of subsets) {
  const recs = sub.map((id) => byId(id) ?? core.virtualProduct("acid", "vinegar"));
  add("storageAnswer", sub, core.storageAnswer(recs));
  add("careAnswer", sub, core.careAnswer(recs));
}

// preferLanguage over every record's printed lines, in each language.
for (const shelf of Object.keys(SHELVES)) {
  const s = shelfOf(shelf);
  const list = s.flatMap((r) => [
    ...r.mixingWarnings.value.map((l) => core.cite(r, "mixingWarnings", l)),
    ...r.firstAid.value.map((l) => core.cite(r, "firstAid", l)),
    ...r.hStatements.value.map(({ original, language, english }) =>
      core.cite(r, "hStatements", { original, language, english }),
    ),
  ]);
  for (const lang of ["en", "nl", "fr", "es", "zh", "other"])
    add("preferLanguage", { list, lang, shelf }, core.preferLanguage(list, lang, s));
}

// Language choice.
const SECONDS = [
  null,
  { lang: "es", confidence: 0.95 },
  { lang: "pt-BR", confidence: 0.95 },
  { lang: "fr", confidence: 0.85 },
  { lang: "nl", confidence: 0.5 },
  { lang: "ZH_hans", confidence: 0.92 },
  { lang: "de", confidence: 0.8 },
  { lang: "ja-JP", confidence: 0.9 },
];
for (const text of pool)
  for (const [n, current] of ["en", "es", "de"].entries())
    for (const second of SECONDS.filter((_, i) => (i + n + text.length) % 5 === 0))
      add(
        "chooseLanguage",
        { text, current, second },
        choose.chooseLanguage(text, current, second),
      );
for (const tags of [
  ["es-MX", "en"],
  ["pt-BR"],
  [],
  ["ZH-Hant-TW"],
  ["hi_IN", "en"],
  ["", "nl"],
  ["und", "fr-CA"],
  ["JA"],
  ["it", "de-AT"],
])
  add("startLanguage", tags, choose.startLanguage(tags));

// Suggestions.
const SELECTIONS = (shelf) => {
  const s = shelfOf(shelf);
  return [[], [s[0]], [s[1]], [s[0], s[1]], s.slice(2, 5), [s[s.length - 1]]];
};
for (const shelf of Object.keys(SHELVES))
  for (const sel of SELECTIONS(shelf))
    for (const lang of core.ANSWER_LANGS)
      add(
        "suggestions",
        { shelf, selected: sel.map((r) => r.id), lang },
        suggestions(shelfOf(shelf), sel, lang),
      );
for (const lang of core.ANSWER_LANGS) {
  add("suggestions", { shelf: null, selected: [], lang }, suggestions([], [], lang));
  add("suggestions", { shelf: "ONE", selected: [], lang }, suggestions([dishUS], [], lang));
}

// fill.
const TEMPLATES = [
  ...new Set(localeStrings(core.LOCALES).filter((s) => /\{\w+\}/.test(s))),
  "{a}{a}{b}",
  "{ a }",
  "{missing} and {name}",
  "{n} items, {x}",
  "{}",
  "plain",
  // Own keys only: built-in names must never resolve.
  "{constructor} {toString} {__proto__} {hasOwnProperty} {valueOf} {a}",
];
const VALUES = [
  {
    a: "bleach",
    b: "vinegar",
    name: "lejía",
    n: 3,
    list: "acids, bleach",
    what: "acids",
    product: "X",
    word: "Gevaar",
    language: "Español",
    label: "Q",
  },
  { n: 1.5, x: 0.1 + 0.2 },
  { n: 1e21, x: -0 },
  { n: 123456789012, x: 1e-7 },
  { a: "$&", b: "$1" },
  { constructor: "own constructor", toString: "own toString", a: "x" },
  {},
];
for (const t of TEMPLATES.sort())
  for (const v of VALUES) add("fill", { template: t, values: v }, core.fill(t, v));

// protect / restore / translateLine.
const LINES = [
  ...printed,
  "Poison Control: 1-800-222-1222",
  "Rinse for 15 minutes with water at 40°C.",
  "Contains 5 % sodium hypochlorite and <5% anionic surfactants.",
  "H314 + H318: causes burns. P301+P330+P331",
  "EUH206 Warning! Do not use with other products.",
  "Bevat citroenzuur en natriumhydroxide.",
  "Enthält Zitronensäure, Amidosulfonsäure.",
  "1,5 l  — 750 ml — 32 fl oz — 2 h — 10 MIN",
  "hipoclorito de sodio 4,5%",
  "Ammonium hydroxide and ammonia solution",
  "chlorine-based, CHLOOR, Chlorbleiche",
  "+31 (0)30 274 88 88",
  "no numbers here",
  "",
  "⟦0⟧ already marked 3",
];
for (const l of [...new Set(LINES)].sort()) add("protect", l, tr.protect(l));
const FAKES = {
  identity: (m) => m,
  upper: (m) => m.toUpperCase(),
  dropFirst: (m) => m.replace("⟦0⟧", ""),
  doubleFirst: (m) => m.replace("⟦0⟧", "⟦0⟧ ⟦0⟧"),
  addDigit: (m) => `${m} 5`,
  invent: (m) => `${m} ⟦99⟧`,
  empty: () => "",
  spaces: (m) => `  ${m}\n `,
  throws: () => {
    throw new Error("no translator");
  },
  reverseWords: (m) => m.split(" ").reverse().join(" "),
};
for (const l of [...new Set(LINES)].sort())
  for (const [name, f] of Object.entries(FAKES)) {
    const out = await tr.translateLine(l, "en", "es", async (t) => f(t));
    add("translateLine", { text: l, fake: name }, out);
  }
for (const [t, kept] of [
  ["⟦0⟧ y ⟦1⟧", ["a"]],
  ["⟦0⟧ y ⟦1⟧", ["a", "b"]],
  ["⟦1⟧ y ⟦0⟧", ["5 %", "H314"]],
  ["⟦0⟧ ⟦0⟧", ["5"]],
  ["sin marcas", []],
  ["sin marcas 3", []],
  ["⟦0⟧ 3", ["5"]],
  ["⟦12⟧", []],
  ["⟦0⟧", ["$&"]],
  ["", []],
])
  add("restore", { translated: t, kept }, tr.restore(t, kept));

// ---------------------------------------------------------------------------------------------
// Constants and fixtures.

const words2 = Object.fromEntries(
  Object.entries(core.WORDS).filter(([, v]) => typeof v === "string"),
);
const out = {
  about:
    "Generated by tools/vectors/export.mjs from the TypeScript sources. Do not edit by hand. Synthetic data only.",
  constants: {
    LOCALES: core.LOCALES,
    ENGLISH_SAFETY: core.ENGLISH_SAFETY,
    LABEL_PROMPT: core.LABEL_PROMPT,
    LABEL_SCHEMA: core.LABEL_SCHEMA,
    ASK_SYSTEM: core.ASK_SYSTEM,
    WORDS: words2,
    WORDS_cantConfirm: core.WORDS.cantConfirm("{name}"),
    WORDS_labelSaysDontMix: core.WORDS.labelSaysDontMix("{name}"),
    DANGEROUS_PAIRS: core.DANGEROUS_PAIRS,
    KIND_WORDS: core.KIND_WORDS,
    HAZARD_CLASSES: core.HAZARD_CLASSES,
    SIGNAL_WORDS: core.SIGNAL_WORDS,
    COLORS: core.COLORS,
    CONTAINERS: core.CONTAINERS,
    LOW_CONFIDENCE: core.LOW_CONFIDENCE,
    INTENTS: core.INTENTS,
    EXPOSURES: core.EXPOSURES,
    CHEMICALS: core.CHEMICALS,
    MAX_MODEL_CHEMICALS: core.MAX_MODEL_CHEMICALS,
    ANSWER_LANGS: core.ANSWER_LANGS,
    LANGUAGES: core.LANGUAGES,
    NEVER_SAFE_BY_LANG: Object.fromEntries(
      Object.entries(core.NEVER_SAFE_BY_LANG).map(([l, list]) => [
        l,
        list.map((re) => ({ source: re.source, flags: re.flags })),
      ]),
    ),
    DETECTOR_MIN: choose.DETECTOR_MIN,
    DETECTOR_SURE: choose.DETECTOR_SURE,
    isAnswerLang: Object.fromEntries(
      [...core.LANGUAGES, "EN", "es-MX", ""].map((l) => [l, core.isAnswerLang(l)]),
    ),
    safetyStrings: Object.fromEntries(
      core.ANSWER_LANGS.map((l) => [l, core.safetyStrings(l) === core.ENGLISH_SAFETY ? "en" : l]),
    ),
  },
  fixtures: {
    products: Object.fromEntries(
      [
        ...new Map([...products, ...badgeVariants.map((r) => [r.id, r]), ...dupById]).entries(),
      ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    ),
    shelves: Object.fromEntries(Object.entries(SHELVES).map(([k, v]) => [k, v.map((r) => r.id)])),
  },
  sections: {},
};

// The raw scanner output (synthetic) → fromRawLabel.
const RAW = {
  name: "  bleach spray ",
  productType: "bathroom cleaner",
  activeIngredients: ["sodium hypochlorite", " ", 5, "sodium hydroxide "],
  hazardClasses: ["hypochlorite", "hypochlorite", "made_up"],
  hazardEvidence: " sodium hypochlorite ",
  isDrainCleaner: false,
  signalWord: "Gevaar",
  pictograms: ["ghs05", "GHS05", "GHS10", "GHS5", "GHS07"],
  hStatements: [
    {
      code: "euh206",
      original: "Let op! Niet gebruiken met andere producten.",
      language: "nl",
      english: "Warning! Do not use with other products.",
    },
    { code: "H314", original: "", language: "nl", english: "x" },
    "H318",
    { original: "Causes skin burns.", language: "", english: "" },
  ],
  mixingWarnings: [
    { original: "Do not mix with acids.", language: "en", english: "" },
    { original: "Niet mengen.", language: "nl-BE", english: "" },
    { original: 5 },
    null,
  ],
  firstAid: [
    {
      original: "Bij inslikken: mond spoelen.",
      language: "nl",
      english: "If swallowed: rinse mouth.",
    },
  ],
  storage: [{ original: "Keep out of reach of children.", language: "en-US" }],
  language: " nl ",
  region: "EU",
  appearance: {
    colors: ["Blue", "blue", "teal", "WHITE"],
    container: "spray",
    scent: " Lemon ",
    size: "750 ml",
  },
  confidence: {
    productType: 0.9,
    activeIngredients: 95,
    hazardClasses: 0.85,
    isDrainCleaner: 1,
    signalWord: -0.2,
    pictograms: "0.9",
    hStatements: 150,
    mixingWarnings: 0.69,
    firstAid: null,
    storage: Number.POSITIVE_INFINITY,
  },
  unreadable: " back label glare ",
};
const RAWS = [
  ["full", RAW],
  ["minimal", {}],
  ["unknownOnly", { hazardClasses: ["unknown"], confidence: { hazardClasses: 1 } }],
  ["unknownPlus", { hazardClasses: ["acid", "unknown"], confidence: { hazardClasses: 0.9 } }],
  ["noConfidence", { ...RAW, confidence: undefined }],
  ["confArray", { ...RAW, confidence: [0.9] }],
  ["regionUS", { ...RAW, region: "US", signalWord: " DANGER " }],
  ["regionBad", { ...RAW, region: "eu", signalWord: "" }],
  ["signalNull", { ...RAW, signalWord: null }],
  ["signalNum", { ...RAW, signalWord: 5 }],
  ["signalAtencion", { ...RAW, signalWord: "¡Atención!" }],
  ["signalPolish", { ...RAW, signalWord: "NIEBEZPIECZEŃSTWO" }],
  ["drainTrue", { ...RAW, isDrainCleaner: true }],
  ["drainString", { ...RAW, isDrainCleaner: "true" }],
  ["noAppearance", { ...RAW, appearance: undefined }],
  ["appearanceArray", { ...RAW, appearance: [] }],
  [
    "appearanceBad",
    { ...RAW, appearance: { colors: "red", container: "bucket", scent: 5, size: 5 } },
  ],
  [
    "appearanceOz",
    { ...RAW, appearance: { colors: ["clear"], container: "jug", scent: "", size: "32 FL OZ" } },
  ],
  [
    "appearanceLitre",
    {
      ...RAW,
      appearance: {
        colors: [],
        container: "refill_pouch",
        scent: "Lavender & Vanilla",
        size: "1,5 L",
      },
    },
  ],
  ["noName", { ...RAW, name: "   " }],
  ["english", { ...RAW, language: "en", mixingWarnings: [{ original: "Do not mix." }] }],
  ["noLanguage", { ...RAW, language: 5 }],
  ["classesNotArray", { ...RAW, hazardClasses: "acid" }],
  ["hsNotArray", { ...RAW, hStatements: { code: "H314" } }],
  ["linesNotArray", { ...RAW, firstAid: "rinse" }],
  [
    "confPercent",
    { ...RAW, confidence: { ...RAW.confidence, hazardClasses: 100, productType: 1.0000001 } },
  ],
  ...Object.entries(fx.EVIDENCE_RAWS).map(([k, v]) => [`evidence-${k}`, v]),
  ["array", []],
  ["null", null],
  ["string", "label"],
  ["number", 5],
];
const scanCases = [];
for (const [key, raw] of RAWS) {
  const rawJson = raw === undefined ? null : JSON.parse(JSON.stringify(raw));
  let res;
  try {
    res = { ok: core.fromRawLabel(rawJson, `scan-${key}`) };
  } catch (e) {
    res = { error: e.message };
  }
  scanCases.push({ in: { raw: rawJson, id: `scan-${key}` }, out: res });
}
sections.fromRawLabel = scanCases;

// Sort every section by its input and drop exact repeats.
for (const [name, list] of Object.entries(sections).sort(([a], [b]) => (a < b ? -1 : 1))) {
  const seen = new Map();
  for (const c of list) {
    const k = JSON.stringify(c.in);
    if (!seen.has(k)) seen.set(k, plain(c));
  }
  out.sections[name] = [...seen.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, v]) => v);
}

mkdirSync(join(repo, "shared/sink-vectors"), { recursive: true });
// Compact, one case per line: small enough for git, still diffable case by case.
const lines = [
  "{",
  `"about": ${JSON.stringify(out.about)},`,
  `"constants": ${JSON.stringify(out.constants)},`,
  `"fixtures": ${JSON.stringify(out.fixtures)},`,
  `"sections": {`,
  Object.entries(out.sections)
    .map(
      ([name, list]) =>
        `${JSON.stringify(name)}: [\n${list.map((c) => JSON.stringify(c)).join(",\n")}\n]`,
    )
    .join(",\n"),
  "}",
  "}",
];
writeFileSync(outFile, `${lines.join("\n")}\n`);
const counts = Object.entries(out.sections).map(([k, v]) => `${k}: ${v.length}`);
console.log(`wrote ${outFile}\n${counts.join("\n")}`);
await server.close();
