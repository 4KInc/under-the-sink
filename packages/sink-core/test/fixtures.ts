/**
 * A synthetic shelf shaped like the real scans. Names are generic and the printed lines are
 * paraphrased, never copied from a real label (real transcriptions stay git-ignored).
 */
import type { HazardClass, LabelRecord, PrintedLine } from "../src/index.js";

const en = (t: string): PrintedLine => ({ original: t, language: "en", english: t });
const nl = (t: string, english: string): PrintedLine => ({ original: t, language: "nl", english });

interface Spec {
  id: string;
  name: string;
  classes: HazardClass[];
  conf?: number;
  drain?: boolean;
  ingredients?: string[];
  mix?: PrintedLine[];
  firstAid?: PrintedLine[];
  firstAidConf?: number;
  storage?: PrintedLine[];
  region?: LabelRecord["region"];
  language?: string;
  hStatements?: (PrintedLine & { code: string })[];
}

export function product(s: Spec): LabelRecord {
  const c = s.conf ?? 0.95;
  return {
    id: s.id,
    name: s.name,
    productType: { value: s.name, confidence: 0.9 },
    activeIngredients: { value: s.ingredients ?? [], confidence: 0.9 },
    hazardClasses: { value: s.classes, confidence: s.classes.includes("unknown") ? 0 : c },
    isDrainCleaner: { value: s.drain ?? false, confidence: 0.9 },
    signalWord: { value: null, printed: null, confidence: 0.9 },
    pictograms: { value: [], confidence: 0.9 },
    hStatements: { value: s.hStatements ?? [], confidence: 0.9 },
    mixingWarnings: { value: s.mix ?? [], confidence: 0.9 },
    firstAid: { value: s.firstAid ?? [], confidence: s.firstAidConf ?? 0.9 },
    storage: { value: s.storage ?? [], confidence: 0.9 },
    language: s.language ?? "en",
    region: s.region ?? "US",
  };
}

// ---- US shelf
export const bleach = product({
  id: "us-bleach",
  name: "chlorine bleach",
  classes: ["hypochlorite"],
  ingredients: ["sodium hypochlorite", "sodium hydroxide"],
  mix: [en("Never mix with acids or other household chemicals; harmful gases can form.")],
  firstAid: [
    en("IF ON SKIN: rinse with plenty of water."),
    en("IF IN EYES: rinse gently with water for 15 minutes."),
    en("IF SWALLOWED: drink a glass of water and call a doctor."),
  ],
  storage: [en("Store upright in a cool place, away from children.")],
});
export const toiletQuat = product({
  id: "us-toilet",
  name: "toilet bowl cleaner",
  classes: ["quaternary_ammonium"],
  ingredients: ["didecyl dimethyl ammonium chloride"],
  mix: [en("Do not use together with chlorine bleach or other chemical products.")],
  firstAid: [en("IF IN EYES: hold eye open and rinse with water.")],
});
export const glass = product({
  id: "us-glass",
  name: "glass cleaner",
  classes: ["ammonia", "solvent"],
  ingredients: ["water", "glycol ether", "ammonium hydroxide"],
  mix: [en("Do not mix with other chemicals.")],
});
export const dishUS = product({
  id: "us-dish",
  name: "dish soap",
  classes: ["enzyme_or_surfactant"],
  ingredients: ["sodium laureth sulfate"],
  mix: [en("Do not mix with other chemicals.")],
});
export const apcQuat = product({
  id: "us-apc",
  name: "all-purpose spray (lemon)",
  classes: ["quaternary_ammonium"],
  ingredients: ["alkyl dimethyl benzyl ammonium chloride"],
});
export const insect = product({
  id: "us-insect",
  name: "plant-oil insect spray",
  classes: ["pesticide"],
  ingredients: ["peppermint oil"],
});

// ---- Dutch shelf
export const bleachGel = product({
  id: "nl-bleach-gel",
  name: "bleach gel",
  classes: ["hypochlorite"],
  region: "EU",
  language: "nl",
  ingredients: ["natriumhypochloriet"],
  mix: [
    nl(
      "Let op! Niet samen met andere producten gebruiken. Er kunnen gevaarlijke gassen (chloor) ontstaan.",
      "Warning! Do not use with other products. Dangerous gases (chlorine) can form.",
    ),
  ],
  firstAid: [
    nl(
      "NA INSLIKKEN: mond spoelen. GEEN braken opwekken.",
      "IF SWALLOWED: rinse mouth. Do NOT induce vomiting.",
    ),
    nl(
      "BIJ CONTACT MET DE OGEN: voorzichtig met water spoelen.",
      "IF IN EYES: rinse carefully with water.",
    ),
  ],
  storage: [nl("Buiten bereik van kinderen bewaren.", "Keep out of reach of children.")],
});
export const descaler = product({
  id: "nl-descaler",
  name: "toilet descaler",
  classes: ["acid"],
  region: "EU",
  language: "nl",
  ingredients: ["waterstofchloride"],
  mix: [
    nl(
      "Niet mengen met bleekmiddel of andere schoonmaakmiddelen.",
      "Do not mix with bleach or other cleaning products.",
    ),
  ],
  firstAid: [nl("BIJ CONTACT MET DE HUID: met water afspoelen.", "IF ON SKIN: rinse with water.")],
});
export const lacticSpray = product({
  id: "nl-lactic",
  name: "disinfectant spray",
  classes: ["acid"],
  region: "EU",
  language: "nl",
  ingredients: ["melkzuur"],
});
export const pods = product({
  id: "nl-pods",
  name: "dishwasher pods",
  classes: ["hydrogen_peroxide", "enzyme_or_surfactant"],
  region: "EU",
  language: "nl",
  ingredients: ["natriumpercarbonaat"],
  hStatements: [
    {
      code: "H318",
      original: "Veroorzaakt ernstig oogletsel.",
      language: "nl",
      english: "Causes serious eye damage.",
    },
  ],
});
export const dishNL = product({
  id: "nl-dish",
  name: "dish soap (green)",
  classes: ["enzyme_or_surfactant"],
  region: "EU",
  language: "nl",
  ingredients: ["anionogene oppervlakteactieve stoffen"],
});
export const handSoapUnknown = product({
  id: "nl-handsoap",
  name: "hand soap (front only)",
  classes: ["unknown"],
  region: "EU",
});
export const lowConfAcid = product({
  id: "x-lowconf",
  name: "blurry cleaner",
  classes: ["acid"],
  conf: 0.4,
});

// ---- Extra kinds for the pair rules
export const drainLye = product({
  id: "x-drain-1",
  name: "drain opener gel",
  classes: ["enzyme_or_surfactant"],
  drain: true,
});
export const drainAcid = product({
  id: "x-drain-2",
  name: "drain unclogger",
  classes: ["acid"],
  drain: true,
});
export const rubbingAlcohol = product({
  id: "x-alcohol",
  name: "rubbing alcohol",
  classes: ["alcohol"],
});
export const peroxide = product({
  id: "x-peroxide",
  name: "hydrogen peroxide",
  classes: ["hydrogen_peroxide"],
});

export const US_SHELF = [bleach, toiletQuat, glass, dishUS, apcQuat, insect];
export const NL_SHELF = [bleachGel, descaler, lacticSpray, pods, dishNL, handSoapUnknown];
export const ALL = [
  ...US_SHELF,
  ...NL_SHELF,
  lowConfAcid,
  drainLye,
  drainAcid,
  rubbingAlcohol,
  peroxide,
];

// ---- Raw cloud reads for the evidence rule (fromRawLabel input): see evidence.test.ts.
export const EVIDENCE_RAWS = {
  // The Pixel gate's orange hand soap: nothing printed but the name, read as a surfactant.
  orangeSoap: {
    name: "hand soap",
    productType: "liquid hand soap",
    activeIngredients: [],
    hazardClasses: ["enzyme_or_surfactant"],
    hazardEvidence: "liquid hand soap",
    signalWord: "",
    pictograms: [],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.9 },
  },
  bleachGel: {
    name: "bleach toilet cleaner gel",
    productType: "toilet cleaner gel",
    activeIngredients: ["natriumhypochloriet", "natriumhydroxide"],
    hazardClasses: ["hypochlorite"],
    hazardEvidence: "Bevat: natriumhypochloriet",
    signalWord: "Gevaar",
    pictograms: ["GHS05"],
    mixingWarnings: [
      {
        original: "Niet gebruiken in combinatie met andere producten.",
        language: "nl",
        english: "Do not use with other products.",
      },
    ],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.95 },
  },
  // A corrosion pictogram and nothing else: keeps acid (GHS05 covers it), not solvent.
  pictogramOnly: {
    name: "descaler",
    hazardClasses: ["acid", "solvent"],
    pictograms: ["GHS05"],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.9 },
  },
  // The reader says acid; nothing printed backs it.
  acidNoEvidence: {
    name: "toilet cleaner",
    activeIngredients: ["Aqua", "Parfum"],
    hazardClasses: ["acid"],
    hazardEvidence: "toilet cleaner",
    language: "en",
    region: "US",
    confidence: { hazardClasses: 0.9 },
  },
  // Dutch compound: "melkzuur" (lactic acid), no signal word or pictogram.
  lacticAcid: {
    name: "disinfectant spray",
    activeIngredients: ["Melkzuur (EC 200-018-0): 0,42 g/100 g"],
    hazardClasses: ["acid"],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.9 },
  },
  // "Zuurstofbleekmiddel" is oxygen bleach: not acid, not chlorine bleach.
  oxygenBleach: {
    name: "dishwasher pods",
    activeIngredients: ["15-30% Zuurstofbleekmiddelen", "Enzymen"],
    hazardClasses: ["acid", "hypochlorite", "hydrogen_peroxide", "enzyme_or_surfactant"],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.9 },
  },
  // Quaternary "ammonium chloride" is not ammonia.
  quatsNotAmmonia: {
    name: "disinfecting wipes",
    activeIngredients: ["Didecyl dimethyl ammonium chloride 0.05%"],
    hazardClasses: ["ammonia", "quaternary_ammonium"],
    language: "en",
    region: "US",
    confidence: { hazardClasses: 0.9 },
  },
  // Named only in a printed statement.
  hStatementOnly: {
    name: "bleach",
    hazardClasses: ["hypochlorite"],
    hStatements: [
      { code: "EUH031", original: "Bevat natriumhypochloriet.", language: "nl", english: "" },
    ],
    language: "nl",
    region: "EU",
    confidence: { hazardClasses: 0.9 },
  },
} as const;
