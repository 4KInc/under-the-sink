/**
 * The label record: what the cloud read from one product's front and back photos.
 * Every field the safety layer relies on carries the model's confidence for that field.
 */

export const HAZARD_CLASSES = [
  "hypochlorite",
  "acid",
  "ammonia",
  "alcohol",
  "hydrogen_peroxide",
  "quaternary_ammonium",
  "solvent",
  "pesticide",
  "enzyme_or_surfactant",
  "unknown",
] as const;
export type HazardClass = (typeof HAZARD_CLASSES)[number];

export const SIGNAL_WORDS = ["DANGER", "WARNING", "CAUTION"] as const;
export type SignalWord = (typeof SIGNAL_WORDS)[number];

/** 0..1 as reported by the model; the safety layer treats anything below LOW_CONFIDENCE as unknown. */
export type Confidence = number;
export const LOW_CONFIDENCE = 0.7;

/** Printed text kept exactly as on the label, plus a short English meaning. */
export interface PrintedLine {
  /** Exactly as printed, in the label's language and script. */
  original: string;
  /** BCP 47 language tag of `original`, e.g. "nl", "en". */
  language: string;
  /** Plain English meaning; equals `original` when the label is English. */
  english: string;
}

/** Plain colour words the front of a product is read as (bottle, liquid or main print). */
export const COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "pink",
  "white",
  "clear",
  "black",
  "brown",
  "silver",
  "gray",
] as const;
export type Color = (typeof COLORS)[number];

/** The form you'd call it by ("the spray", "the wipes"). */
export const CONTAINERS = [
  "spray",
  "squeeze_bottle",
  "bottle",
  "jug",
  "gel_bottle",
  "aerosol",
  "pump",
  "wipes",
  "pods",
  "tub",
  "box",
  "refill_pouch",
  "other",
] as const;
export type Container = (typeof CONTAINERS)[number];

/** What the front looks like: how people tell two dish soaps apart ("the orange one"). */
export interface Appearance {
  colors: Color[];
  container: Container;
  /** Printed scent or flavour ("lemon", "lavender"), lower case; "" if none. */
  scent: string;
  /** Printed size in millilitres (fl oz and litres converted); null if not printed. */
  sizeMl: number | null;
}

export interface LabelRecord {
  id: string;
  /** Generic working name ("bleach gel", "toilet descaler"), never a brand. */
  name: string;
  productType: { value: string; confidence: Confidence };
  activeIngredients: { value: string[]; confidence: Confidence };
  /** A product can belong to more than one class (e.g. an acid cleaner with quats). */
  hazardClasses: { value: HazardClass[]; confidence: Confidence };
  /** Drain cleaners get their own flag: any two together are a dangerous pair. */
  isDrainCleaner: { value: boolean; confidence: Confidence };
  /** `value` on the US scale; `printed` exactly as on the label ("Gevaar", "WARNING"). */
  signalWord: { value: SignalWord | null; printed: string | null; confidence: Confidence };
  /** EU/GHS pictogram codes printed on the label, e.g. "GHS05". */
  pictograms: { value: string[]; confidence: Confidence };
  /** EU H-statements, e.g. { code: "EUH031", ... }. */
  hStatements: { value: (PrintedLine & { code: string })[]; confidence: Confidence };
  mixingWarnings: { value: PrintedLine[]; confidence: Confidence };
  firstAid: { value: PrintedLine[]; confidence: Confidence };
  storage: { value: PrintedLine[]; confidence: Confidence };
  /** Main language of the label. */
  language: string;
  /** Where the label was bought, which decides the emergency numbers shown. */
  region: "US" | "EU" | "other";
  /** From the front photo (scans before 2026-11-28 don't have it). Never used for safety. */
  appearance?: Appearance;
  /** Generic name in other languages ({ es: "lejía con cloro" }), when known. Display only. */
  names?: Partial<Record<string, string>>;
  /**
   * Set by the evidence rule on cloud reads: the printed thing behind each kept class, and the
   * claimed classes that had none (now "unknown"). Absent on records written by hand.
   */
  hazardBasis?: {
    hazardClass: HazardClass;
    source:
      | "signalWord"
      | "pictogram"
      | "hStatements"
      | "mixingWarnings"
      | "activeIngredients"
      | "hazardEvidence";
    text: string;
  }[];
  hazardDropped?: HazardClass[];
}
