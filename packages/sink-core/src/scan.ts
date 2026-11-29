/**
 * Scan: the cloud reads one product's photos (front + back) into a LabelRecord.
 * LABEL_PROMPT and LABEL_SCHEMA go to the model; fromRawLabel() validates and normalises whatever
 * comes back. Anything missing, malformed or out of range becomes "unknown" with confidence 0,
 * never a guess, so the safety layer sees the gap and says "I can't confirm what's in it".
 */
import { nfc } from "./text.js";
import { requireEvidence } from "./evidence.js";
import {
  COLORS,
  CONTAINERS,
  HAZARD_CLASSES,
  type Appearance,
  type Color,
  type Container,
  type Confidence,
  type HazardClass,
  type LabelRecord,
  type PrintedLine,
  type SignalWord,
} from "./record.js";

export const LABEL_PROMPT = `You are reading the label of ONE household cleaning or pest-control product from its photos (front, back, sometimes a side). Read only what is printed. Never use what you remember about a brand.

Return JSON with:
- name: a short generic name in English, NEVER a brand ("chlorine bleach", "toilet descaler", "glass cleaner").
- productType: what the product is for, in plain English.
- activeIngredients: ingredients as printed (any list headed active ingredients, ingredients, contains, bevat, ingrediënten). Copy names exactly. Empty if none is printed.
- hazardClasses: every class that applies, from the printed ingredients and warnings:
  hypochlorite (sodium/calcium hypochlorite, "bleach", "chlorine", "javel", "bleek", "chloor"),
  acid (hydrochloric, sulfuric, phosphoric, citric, lactic, formic, sulfamic, acetic acid, vinegar, "zuur", "ontkalker"/descaler, toilet bowl acids),
  ammonia (ammonia, ammonium hydroxide; NOT quaternary ammonium compounds),
  alcohol (ethanol, isopropanol, "alcohol" as a solvent). NOT alcohol: ethoxylated alcohols, alcohol ethoxylates, "alcoholen … geëthoxyleerd", fatty alcohols, C9-C15 alcohols ethoxylated; these are surfactants (enzyme_or_surfactant).
  hydrogen_peroxide (hydrogen peroxide, "waterstofperoxide", peroxide bleach),
  quaternary_ammonium (benzalkonium chloride, alkyl dimethyl benzyl ammonium chloride, didecyldimethylammonium chloride, "quats"),
  solvent (glycol ethers, petroleum distillates, propellants such as butane/propane, limonene used as a solvent),
  pesticide (any insecticide or pesticide active, including plant oils sold as insect control),
  enzyme_or_surfactant (only soaps, surfactants or enzymes and nothing in the classes above),
  unknown (you cannot tell from what is printed).
  A product can have several classes. Use unknown rather than guessing.
- hazardEvidence: the exact printed words that made you choose each class, e.g. "sodium hypochlorite" or "contains hydrochloric acid". Empty string if unknown.
- isDrainCleaner: true only if the label says it unclogs or opens drains.
- signalWord: the hazard signal word exactly as printed, in its own language: US DANGER, WARNING or CAUTION; EU (printed on its own, usually under or beside the pictograms) e.g. Gevaar, Waarschuwing, Danger, Attention, Gefahr, Achtung, Peligro, Atención. Only a standalone signal word, not "Attention!" or "Let op!" starting a sentence. null if none is printed.
- pictograms: GHS pictogram codes you can SEE (GHS01 explosive, GHS02 flame, GHS03 oxidiser, GHS04 gas cylinder, GHS05 corrosion, GHS06 skull, GHS07 exclamation mark, GHS08 health hazard, GHS09 environment). Empty if none.
- hStatements: EU hazard statements printed with or without their code (H314, H318, H319, H315, H400, H411, EUH031, EUH206, EUH208…). code (or "" if no code is printed), original text exactly as printed, english meaning.
- mixingWarnings: every printed warning about mixing or using with other products or releasing gas ("Do not mix with…", "Niet gebruiken in combinatie met andere producten", "Kan gevaarlijke gassen (chloor) vrijkomen", EUH206, EUH031). original exactly as printed, language (BCP 47), english meaning. If the label is bilingual, give each language version.
- firstAid: printed first-aid instructions (FIRST AID, "Bij inslikken", "Bij contact met de ogen"…), one entry per printed sentence or line. original, language, english.
- storage: printed storage and keep-away text ("Keep out of reach of children", "Buiten bereik van kinderen houden", "Store in a cool place"…). original, language, english.
- language: the main language of the label (BCP 47).
- region: "US" if the label shows US-style signal words/EPA/Poison Control or US units; "EU" if it shows EU pictograms, H-statements or an EU address; else "other".
- appearance: what the FRONT of the product looks like, so a person can say "the orange one" or "the spray": colors (1–3 main colours of the bottle, liquid or main print, from: ${COLORS.join(", ")}; "clear" for see-through), container (${CONTAINERS.join(", ")}), scent (a printed scent or flavour word in English, lower case, e.g. "lemon", "lavender"; "" if none), size (the printed net amount exactly as printed, e.g. "750 ml", "32 FL OZ", "1 L"; "" if none).
- confidence: for each field above, 0 to 1: how sure you are that you read it fully and correctly. Use below 0.5 if the text is blurred, cut off, curved out of view or too small to read.
- unreadable: describe any part of the label you could not read (blurred, cut off, glare), or "".

Copy printed text exactly, including accents and capitals. Do not translate inside "original". Do not summarise warnings into one line when the label prints several.`;

const LINE = {
  type: "object",
  properties: {
    original: { type: "string" },
    language: { type: "string" },
    english: { type: "string" },
  },
  required: ["original", "language", "english"],
} as const;

const CONF_FIELDS = [
  "productType",
  "activeIngredients",
  "hazardClasses",
  "isDrainCleaner",
  "signalWord",
  "pictograms",
  "hStatements",
  "mixingWarnings",
  "firstAid",
  "storage",
] as const;
type ConfField = (typeof CONF_FIELDS)[number];

export const LABEL_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    productType: { type: "string" },
    activeIngredients: { type: "array", items: { type: "string" } },
    hazardClasses: { type: "array", items: { type: "string", enum: [...HAZARD_CLASSES] } },
    hazardEvidence: { type: "string" },
    isDrainCleaner: { type: "boolean" },
    signalWord: { type: ["string", "null"] },
    pictograms: { type: "array", items: { type: "string" } },
    hStatements: {
      type: "array",
      items: {
        type: "object",
        properties: { code: { type: "string" }, ...LINE.properties },
        required: ["code", ...LINE.required],
      },
    },
    mixingWarnings: { type: "array", items: LINE },
    firstAid: { type: "array", items: LINE },
    storage: { type: "array", items: LINE },
    language: { type: "string" },
    region: { type: "string", enum: ["US", "EU", "other"] },
    appearance: {
      type: "object",
      properties: {
        colors: { type: "array", items: { type: "string", enum: [...COLORS] } },
        container: { type: "string", enum: [...CONTAINERS] },
        scent: { type: "string" },
        size: { type: "string" },
      },
      required: ["colors", "container", "scent", "size"],
    },
    confidence: {
      type: "object",
      properties: Object.fromEntries(CONF_FIELDS.map((f) => [f, { type: "number" }])),
      required: [...CONF_FIELDS],
    },
    unreadable: { type: "string" },
  },
  required: [
    "name",
    "productType",
    "activeIngredients",
    "hazardClasses",
    "hazardEvidence",
    "isDrainCleaner",
    "signalWord",
    "pictograms",
    "hStatements",
    "mixingWarnings",
    "firstAid",
    "storage",
    "language",
    "region",
    "appearance",
    "confidence",
    "unreadable",
  ],
} as const;

/** The record plus what the scan alone knows (kept for review, not used by the safety rules). */
export interface ScannedLabel extends LabelRecord {
  hazardEvidence: string;
  unreadable: string;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? nfc(v).trim() : "");
const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(str).filter((s) => s.length > 0) : [];

function conf(raw: unknown, field: ConfField): Confidence {
  const c = isObj(raw) ? raw[field] : undefined;
  if (typeof c !== "number" || !Number.isFinite(c)) return 0;
  // Some models answer 0–100; read anything above 1 as a percentage.
  const v = c > 1 ? c / 100 : c;
  return Math.min(1, Math.max(0, v));
}

function line(v: unknown, fallbackLang: string): PrintedLine | null {
  if (!isObj(v)) return null;
  const original = str(v["original"]);
  if (!original) return null;
  const language = str(v["language"]) || fallbackLang;
  const english = str(v["english"]) || (language.startsWith("en") ? original : "");
  return { original, language, english };
}

function lines(v: unknown, lang: string): PrintedLine[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => line(x, lang)).filter((x): x is PrintedLine => x !== null);
}

const GHS = /^GHS0[1-9]$/;

/**
 * Printed signal words → the US scale. EU CLP has two words (Danger, Warning); each language prints
 * its own. Anything not listed stays null (the printed word is still kept for display).
 */
const SIGNAL_MAP: Readonly<Record<string, SignalWord>> = {
  danger: "DANGER",
  gevaar: "DANGER",
  gefahr: "DANGER",
  peligro: "DANGER",
  pericolo: "DANGER",
  perigo: "DANGER",
  fara: "DANGER",
  niebezpieczeństwo: "DANGER",
  warning: "WARNING",
  waarschuwing: "WARNING",
  attention: "WARNING",
  achtung: "WARNING",
  atención: "WARNING",
  atencion: "WARNING",
  attenzione: "WARNING",
  atenção: "WARNING",
  varning: "WARNING",
  uwaga: "WARNING",
  caution: "CAUTION",
  precaución: "CAUTION",
  precaucion: "CAUTION",
};

export function signalWordFor(printed: string | null): SignalWord | null {
  if (printed !== null) printed = nfc(printed);
  if (!printed) return null;
  const key = printed.toLowerCase().replace(/[^\p{L}]/gu, "");
  return SIGNAL_MAP[key] ?? null;
}

/** "750 ml", "32 FL OZ", "1,5 L" → millilitres; null if there is no amount. */
export function sizeToMl(printed: string): number | null {
  printed = nfc(printed);
  const m = /(\d+(?:[.,]\d+)?)\s*(ml|l|liter|litre|fl\.?\s*oz|oz)(?![\p{L}\p{N}])/iu.exec(printed);
  if (!m) return null;
  const n = Number((m[1] as string).replace(",", "."));
  const unit = (m[2] as string).toLowerCase().replace(/[.\s]/g, "");
  const ml = unit === "ml" ? n : unit.startsWith("l") ? n * 1000 : n * 29.5735;
  return Math.round(ml);
}

function appearance(v: unknown): Appearance | undefined {
  if (!isObj(v)) return undefined;
  const colors = [...new Set(strs(v["colors"]).map((c) => c.toLowerCase()))].filter(
    (c): c is Color => (COLORS as readonly string[]).includes(c),
  );
  const ct = str(v["container"]);
  const container: Container = (CONTAINERS as readonly string[]).includes(ct)
    ? (ct as Container)
    : "other";
  return {
    colors,
    container,
    scent: str(v["scent"]).toLowerCase(),
    sizeMl: sizeToMl(str(v["size"])),
  };
}

/** Validate and normalise the model's JSON. Never throws on bad content; only on a non-object. */
export function fromRawLabel(raw: unknown, id: string): ScannedLabel {
  if (!isObj(raw)) throw new Error("The label reader returned no record.");
  const c = raw["confidence"];
  const language = str(raw["language"]) || "und";

  let classes = strs(raw["hazardClasses"]).filter((h): h is HazardClass =>
    (HAZARD_CLASSES as readonly string[]).includes(h),
  );
  classes = [...new Set(classes)];
  // "unknown" alongside real classes means the reader isn't sure of the whole picture: keep both,
  // the safety layer treats any unknown as "can't confirm".
  if (classes.length === 0) classes = ["unknown"];
  const classConf = classes.length === 1 && classes[0] === "unknown" ? 0 : conf(c, "hazardClasses");

  const printedSignal = str(raw["signalWord"]) || null;
  const signal = signalWordFor(printedSignal);

  const hs = Array.isArray(raw["hStatements"])
    ? raw["hStatements"]
        .map((h) => {
          const l = line(h, language);
          return l && isObj(h) ? { code: str(h["code"]).toUpperCase(), ...l } : null;
        })
        .filter((x): x is PrintedLine & { code: string } => x !== null)
    : [];

  const region = raw["region"];
  const cited = str(raw["hazardEvidence"]);
  return requireEvidence(
    {
      id,
      name: str(raw["name"]) || "unnamed product",
      productType: { value: str(raw["productType"]), confidence: conf(c, "productType") },
      activeIngredients: {
        value: strs(raw["activeIngredients"]),
        confidence: conf(c, "activeIngredients"),
      },
      hazardClasses: { value: classes, confidence: classConf },
      isDrainCleaner: {
        value: raw["isDrainCleaner"] === true,
        confidence: conf(c, "isDrainCleaner"),
      },
      signalWord: { value: signal, printed: printedSignal, confidence: conf(c, "signalWord") },
      pictograms: {
        value: [...new Set(strs(raw["pictograms"]).map((p) => p.toUpperCase()))].filter((p) =>
          GHS.test(p),
        ),
        confidence: conf(c, "pictograms"),
      },
      hStatements: { value: hs, confidence: conf(c, "hStatements") },
      mixingWarnings: {
        value: lines(raw["mixingWarnings"], language),
        confidence: conf(c, "mixingWarnings"),
      },
      firstAid: { value: lines(raw["firstAid"], language), confidence: conf(c, "firstAid") },
      storage: { value: lines(raw["storage"], language), confidence: conf(c, "storage") },
      language,
      region: region === "US" || region === "EU" ? region : "other",
      hazardEvidence: cited,
      unreadable: str(raw["unreadable"]),
      ...(appearance(raw["appearance"])
        ? { appearance: appearance(raw["appearance"]) as Appearance }
        : {}),
    },
    cited,
  );
}
