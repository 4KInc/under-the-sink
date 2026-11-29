/**
 * Evidence rule (plain code, run on every cloud label record in `fromRawLabel`, before it's saved).
 * A hazard class the reader claims is kept only when the record cites printed evidence for it:
 *   - a printed signal word (DANGER / WARNING / CAUTION or a localized one),
 *   - a GHS pictogram that covers that class,
 *   - a printed hazard statement or "do not mix" warning naming it,
 *   - a printed ingredient (the active-ingredient list, or the printed words the reader cites in
 *     `hazardEvidence`) that maps to it through the vocabulary below.
 * Anything else becomes "unknown", which the safety layer answers "I can't confirm what's in …".
 * Never upgrades: a class the reader didn't claim is never added. Printed quotes stay as they are.
 */
import { nfc } from "./text.js";
import type { HazardClass, LabelRecord } from "./record.js";
import { namedKinds } from "./rules.js";

export type EvidenceSource =
  | "signalWord"
  | "pictogram"
  | "hStatements"
  | "mixingWarnings"
  | "activeIngredients"
  | "hazardEvidence";

/** Why a class was kept: the printed thing that supports it. */
export interface HazardBasis {
  hazardClass: HazardClass;
  source: EvidenceSource;
  /** The printed text (or pictogram code / signal word) exactly as in the record. */
  text: string;
}

/**
 * Printed ingredient words → class. Matched anywhere in a word, so Dutch and German compounds
 * count ("melkzuur", "natriumhypochloriet", "Zitronensäure"); look-alikes are excluded
 * ("zuurstof" is oxygen, quaternary "ammonium chloride" isn't ammonia, oxygen bleach isn't chlorine).
 */
export const INGREDIENT_WORDS: Readonly<Record<Exclude<HazardClass, "unknown">, string>> = {
  hypochlorite:
    "hypochlori|chlorine[ -]based bleach|op chloor gebaseerde|chloorbleek|aktivchlor|actief chloor|chlore actif|cloro activo|(?<!oxygen[ -])(?<!zuurstof)bleach(?!ing)|javel|lej[ií]a",
  acid: "(?<![\\p{L}])acid(?!ity)|acide|[áa]cido|zuur(?!stof)|zure(?!n?stof)|s[äa]ure|vinegar|azijn|vinaigre|essig|vinagre|hydrogeenchloride|hydrogen chloride|chlorwasserstoff|chlorure d'hydrog",
  ammonia:
    "(?<![\\p{L}])(?:ammonia|ammoniak|ammoniaque|amon[ií]aco)(?![\\p{L}])|ammonium ?hydroxide|ammoniumhydroxide|hydroxyde d'ammonium",
  alcohol:
    "ethanol|isopropanol|propan-2-ol|isopropyl alcohol|alcohol denat|ethylalcohol|ethyl alcohol|spiritus|(?<![\\p{L}])(?:alcohol|alkohol|alcool)(?![\\p{L}])",
  hydrogen_peroxide:
    "peroxid|peroxyd|per[óo]xido|percarbona|perborat|zuurstofbleek|oxygen[ -]?(?:based )?bleach|op zuurstof gebaseerde|sauerstoffbleich|actieve zuurstof|active oxygen",
  quaternary_ammonium:
    "quaternar|(?<![\\p{L}])quats?(?![\\p{L}])|benzalkonium|ammonium ?chlorid|ammoniumchlorid|chlorure d.{0,30}ammonium|didecyl|dimethyl ?benzyl|cationic surfact|kationische|kationogene|cationische",
  solvent:
    "solvent|oplosmiddel|l[öo]sungsmittel|disolvente|glycol|butoxy|methoxy|phenoxy|naphtha|petroleum distillate|hydrocarbon|koolwaterstof|isoparaffin|acetone|aceton|limonene",
  pesticide:
    "pesticid|insecticid|insektizid|insect|permethrin|pyrethr|piperonyl|tetramethrin|imiprothrin|deltamethrin|bifenthrin|geraniol|peppermint oil|cedarwood oil",
  enzyme_or_surfactant:
    "surfact|tensid|tensio|oppervlakteactie|agents? de surface|anionogen|niet-ionogen|nonionic|non-ionic|anionic|amphoter|sulfonat|sulfate|sulphate|sulfaat|laureth|lauryl|betain|glucosid|ethoxyl|alketh|pareth|enzym|protease|amylase|subtilisin|lipase|detergent",
};

const INGREDIENT_RE = Object.fromEntries(
  Object.entries(INGREDIENT_WORDS).map(([k, v]) => [k, new RegExp(v, "iu")]),
) as Readonly<Record<Exclude<HazardClass, "unknown">, RegExp>>;

/** The classes each GHS pictogram can stand for on a household cleaner. */
export const PICTOGRAM_CLASSES: Readonly<Record<string, readonly HazardClass[]>> = {
  GHS02: ["alcohol", "solvent", "pesticide"],
  GHS03: ["hypochlorite", "hydrogen_peroxide"],
  GHS05: [
    "hypochlorite",
    "acid",
    "ammonia",
    "hydrogen_peroxide",
    "quaternary_ammonium",
    "enzyme_or_surfactant",
  ],
  GHS06: ["pesticide", "ammonia"],
  GHS07: [
    "hypochlorite",
    "acid",
    "ammonia",
    "alcohol",
    "hydrogen_peroxide",
    "quaternary_ammonium",
    "solvent",
    "pesticide",
    "enzyme_or_surfactant",
  ],
  GHS08: ["solvent", "pesticide"],
  GHS09: ["hypochlorite", "quaternary_ammonium", "pesticide", "solvent", "ammonia", "acid"],
};

/** The printed lines that can name a class, with where they came from. */
function printedLines(r: LabelRecord, cited: string): { source: EvidenceSource; text: string }[] {
  return [
    ...r.hStatements.value.map((h) => ({
      source: "hStatements" as const,
      text: [h.code, h.original, h.english].filter(Boolean).join(" "),
    })),
    ...r.mixingWarnings.value.map((l) => ({
      source: "mixingWarnings" as const,
      text: `${l.original} ${l.english}`,
    })),
    ...r.activeIngredients.value.map((t) => ({ source: "activeIngredients" as const, text: t })),
    ...(cited ? [{ source: "hazardEvidence" as const, text: cited }] : []),
  ];
}

/** The first printed evidence for one class, or null. */
export function evidenceFor(
  r: LabelRecord,
  c: HazardClass,
  cited = "",
): { source: EvidenceSource; text: string } | null {
  if (c === "unknown") return null;
  if (r.signalWord.printed && r.signalWord.value)
    return { source: "signalWord", text: r.signalWord.printed };
  const pic = r.pictograms.value.find((p) => (PICTOGRAM_CLASSES[p] ?? []).includes(c));
  if (pic) return { source: "pictogram", text: pic };
  for (const l of printedLines(r, cited)) {
    const text = nfc(l.text);
    const named =
      (l.source === "hStatements" || l.source === "mixingWarnings") && namedKinds(text).has(c);
    if (named || INGREDIENT_RE[c].test(text)) return l;
  }
  return null;
}

/**
 * Keep only the claimed classes that have printed evidence; the rest become "unknown". Returns the
 * record with `hazardClasses` replaced (confidence 0 when nothing is left), `hazardBasis` (what
 * justified each kept class) and `hazardDropped` (claimed classes without evidence).
 */
export function requireEvidence<T extends LabelRecord>(r: T, cited = ""): T {
  const kept: HazardClass[] = [];
  const basis: HazardBasis[] = [];
  const dropped: HazardClass[] = [];
  let unknown = false;
  for (const c of r.hazardClasses.value) {
    if (c === "unknown") {
      unknown = true;
      continue;
    }
    const e = evidenceFor(r, c, cited);
    if (e) {
      kept.push(c);
      basis.push({ hazardClass: c, ...e });
    } else {
      dropped.push(c);
      unknown = true;
    }
  }
  const value: HazardClass[] = [...kept, ...(unknown ? (["unknown"] as const) : [])];
  const onlyUnknown = kept.length === 0;
  return {
    ...r,
    hazardClasses: { value, confidence: onlyUnknown ? 0 : r.hazardClasses.confidence },
    hazardBasis: basis,
    hazardDropped: dropped,
  };
}
