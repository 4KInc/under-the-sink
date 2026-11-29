/**
 * Every fixed sentence an answer can show, hand-written per language. NO runtime machine
 * translation of any of these, ever: the Translator API is only used for printed label lines, and
 * always under the original, labelled.
 *
 * `reviewed: true` locales carry their own safety strings (every key, checked by the type and by
 * test/locales.test.ts). Unreviewed locales have `safety: null`: their safety text falls back to
 * English while the screen around it (buttons, hints, suggestions) is in the language.
 *
 * Wording is deliberately conservative and never says a combination is safe (test/locales.test.ts
 * runs the never-safe check per language). Placeholders are {name}.
 */
import type { Kind } from "./rules.js";

export const ANSWER_LANGS = ["en", "es", "nl", "fr", "de", "zh", "ja", "hi"] as const;
export type AnswerLang = (typeof ANSWER_LANGS)[number];

export const isAnswerLang = (x: string): x is AnswerLang =>
  (ANSWER_LANGS as readonly string[]).includes(x);

/** Safety text: every string the safety core emits, by key (WORDS, rule reasons, kind words). */
export interface SafetyStrings {
  dontUseTogether: string;
  dontMix: string;
  /** {name} */
  cantConfirm: string;
  /** {name} */
  labelSaysDontMix: string;
  /** {product} {what} */
  labelSaysNotWith: string;
  noPrintedDanger: string;
  oneThenOther: string;
  whichProducts: string;
  nameTwo: string;
  exposureHeadline: string;
  exposureUnknownProduct: string;
  noFirstAidPrinted: string;
  firstAidUnsure: string;
  emergency: string;
  poisonControlUS: string;
  whichProductWasIt: string;
  whichOne: string;
  firstAidNoRouteMatch: string;
  careHeadline: string;
  careDangerousPairs: string;
  careSignalWords: string;
  careNothingPrinted: string;
  storeApart: string;
  storeNoReaction: string;
  infoHeadline: string;
  infoNote: string;
  onDevice: string;
  online: string;
  generalRule: string;
  /** {list} */
  contains: string;
  /** Dangerous-pair reasons, by rule id. */
  rules: Record<
    | "bleach+acid"
    | "bleach+ammonia"
    | "bleach+alcohol"
    | "bleach+peroxide"
    | "peroxide+acid"
    | "drain+drain",
    string
  >;
  /** Plain words for each kind ("bleach", "acids"). */
  kinds: Record<Kind, string>;
  /** Footer: "I only go by what the labels say…". */
  disclaimer: string;
  /** "Why: from the labels" */
  why: string;
  /** {name}: "From the {name} label" */
  fromLabel: string;
  /** Read aloud, before each quoted label line. */
  labelSays: string;
  /** Badge: signal word DANGER, in the app language. */
  badgeDanger: string;
  /** Badge: signal word WARNING. */
  badgeWarning: string;
  /** Badge: signal word CAUTION. */
  badgeCaution: string;
  /** Badge: GHS06 pictogram. */
  badgeToxic: string;
  /** Badge: GHS05 pictogram. */
  badgeCorrosive: string;
  /** Badge: GHS08 pictogram. */
  badgeHealth: string;
  /** Badge: GHS07 pictogram. */
  badgeIrritant: string;
  /** Badge: GHS09 pictogram. */
  badgeEnvironment: string;
  /** Badge: bleach, acid, ammonia or drain cleaner with no signal word or pictogram. */
  badgeCheck: string;
  /** Badge: class unknown or low confidence. */
  badgeCantConfirm: string;
}

/** The screen around the answer. Every locale has all of these. */
export interface UiStrings {
  /** The language's own name ("Español"). */
  name: string;
  /** Short code on the language chip ("ES"). */
  short: string;
  askTitle: string;
  hint: string;
  placeholder: string;
  yourQuestion: string;
  ask: string;
  checking: string;
  suggested: string;
  /** {a} {b} */
  pairQuestion: string;
  /** {a} */
  skinQuestion: string;
  careQuestion: string;
  storeQuestion: string;
  /** {name}: the chip re-ask after "Which product was it?" */
  itWas: string;
  /** {a} {b} */
  pairAnd: string;
  with: string;
  /** {word} */
  printed: string;
  /** {n} */
  showAll: string;
  showOne: string;
  /** {name} */
  seeLabelPhoto: string;
  /** Under a chemical the question named that isn't on the shelf ("vinegar"). */
  notOnShelf: string;
  labelCap: string;
  translatedOnDevice: string;
  translatedFromLabel: string;
  call911: string;
  call112: string;
  callPoison: string;
  readAloud: string;
  stopReading: string;
  /** {language} */
  noVoice: string;
  labelNotRead: string;
  speak: string;
  stopListening: string;
  listening: string;
  /** {language} */
  languageChip: string;
  /** {language} */
  switched: string;
  browserSpeech: string;
  /** {label} */
  earlier: string;
  clear: string;
  askingAbout: string;
  answers: string;
  deviceDownloadable: string;
  deviceGet: string;
  deviceDownloading: string;
  deviceReady: string;
  warming: string;
  /** Header tab: the shelf screen. */
  tabShelf: string;
  /** Header tab: the ask screen. */
  tabAsk: string;
  /** Name of the tab bar (screen readers). */
  screensNav: string;
  /** Header menu that loads a sample shelf. */
  samples: string;
  /** The bundled US sample shelf. */
  sampleUs: string;
  /** The bundled Dutch sample shelf. */
  sampleNl: string;
  /** The sample shelves are missing from this build. */
  samplesMissing: string;
  /** Empty shelf: title. */
  emptyTitle: string;
  /** Empty shelf: what to do. */
  emptyLede: string;
  /** Button and Add screen title. */
  addProduct: string;
  /** Empty shelf: choose a sample shelf. */
  whichSample: string;
  /** Empty shelf: show the sample shelves. */
  trySample: string;
  /** Shelf screen title. */
  shelfTitle: string;
  /** Count, one product. */
  productsOne: string;
  /** Count, {n} products. */
  productsMany: string;
  /** {products} (the count), {n} selected. */
  countSelected: string;
  /** {products} (the count), nothing selected. */
  countSaved: string;
  /** Shelf hint on a phone. */
  hintTap: string;
  /** Shelf hint on a wide screen. */
  hintSelect: string;
  /** The shelf could not be saved. */
  storageFull: string;
  /** Shelf button with {n} selected. */
  askAboutThese: string;
  /** Shelf button with nothing selected. */
  askAboutShelf: string;
  /** Tile menu button name ({name}). */
  moreFor: string;
  /** Tile menu: remove. */
  remove: string;
  /** Tile menu: remove {name} (screen readers). */
  removeName: string;
  /** Close a menu. */
  cancel: string;
  /** Add screen: what to photograph. */
  addLede: string;
  /** Photo tile: front. */
  photoFront: string;
  /** Photo tile: front, hint. */
  photoFrontHint: string;
  /** Photo tile: back label. */
  photoBack: string;
  /** Photo tile: back label, hint. */
  photoBackHint: string;
  /** A taken photo's description ({label}). */
  photoAlt: string;
  /** A taken photo without a preview ({label}). */
  photoAdded: string;
  /** Take a photo again. */
  retake: string;
  /** Progress while reading. */
  readingLabel: string;
  /** Expected time ({n} seconds). */
  aboutSeconds: string;
  /** Under the progress bar. */
  needsInternetOnce: string;
  /** Add screen while offline. */
  offlineAdd: string;
  /** Duplicate dialog title. */
  alreadyOnShelf: string;
  /** Duplicate dialog text ({name}). */
  looksLike: string;
  /** Duplicate: replace the old one. */
  replace: string;
  /** Duplicate: keep both. */
  keepBoth: string;
  /** Retry reading. */
  tryAgain: string;
  /** Start reading. */
  readLabel: string;
  /** Both photos missing. */
  takeBoth: string;
  /** Front photo missing. */
  nowFront: string;
  /** Back photo missing. */
  nowBack: string;
  /** Leave the Add screen. */
  backToShelf: string;
  /** Reading failed: offline. */
  scanOffline: string;
  /** Reading failed: cloud kill switch off. */
  scanPaused: string;
  /** Reading failed. */
  scanFailed: string;
  /** Any other error. */
  somethingWrong: string;
}

export interface Locale {
  lang: AnswerLang;
  /** BCP 47 tag for speech recognition and synthesis. */
  tag: string;
  /** Hand-written and checked: safety text in this language. Otherwise it falls back to English. */
  reviewed: boolean;
  safety: SafetyStrings | null;
  ui: UiStrings;
}

const EN_SAFETY: SafetyStrings = {
  dontUseTogether: "Don't use these together",
  dontMix: "Don't mix them",
  cantConfirm: "I can't confirm what's in {name}.",
  labelSaysDontMix: "The {name} label says not to mix it with other products.",
  labelSaysNotWith: "The {product} label says not to use it with {what}.",
  noPrintedDanger: "No danger is printed on these labels, but cleaners shouldn't be mixed.",
  oneThenOther: "Use one, rinse, then the other.",
  whichProducts: "Which products do you mean?",
  nameTwo: "Name two products from your shelf, or add the one you mean.",
  exposureHeadline: "What the label says to do",
  exposureUnknownProduct: "I don't know which product it was. Check its label.",
  noFirstAidPrinted: "I couldn't find first-aid text on this label. Check the label itself.",
  firstAidUnsure: "I may not have read all of the first-aid text. Check the label itself.",
  emergency:
    "If someone swallowed it, is having trouble breathing, or got it in their eyes: call emergency services now (911 / 112).",
  poisonControlUS: "Poison Control: 1-800-222-1222",
  whichProductWasIt: "Which product was it?",
  whichOne: "Which one?",
  firstAidNoRouteMatch:
    "The label doesn't say what to do for this exactly. Here is all of its first-aid text.",
  careHeadline: "Take care with these",
  careDangerousPairs: "Never use these together:",
  careSignalWords: "These labels carry a danger or warning word:",
  careNothingPrinted:
    "No danger or warning word is printed on these labels. Still, use one product at a time and rinse in between.",
  storeApart: "Keep these apart",
  storeNoReaction:
    "Nothing on these labels says they react with each other. Keep each one closed, in its own bottle, out of children's reach.",
  infoHeadline: "Here's what these labels say",
  infoNote: "I only go by what the labels say. Use one product at a time and rinse in between.",
  onDevice: "Instant · offline-ready",
  online: "Answered online",
  generalRule: "General rule, not from a label",
  contains: "contains {list}",
  rules: {
    "bleach+acid": "Bleach and acids together release chlorine gas, which harms your lungs.",
    "bleach+ammonia": "Bleach and ammonia together release chloramine gas, which harms your lungs.",
    "bleach+alcohol": "Bleach and alcohol together can make chloroform and other harmful gases.",
    "bleach+peroxide":
      "Bleach and hydrogen peroxide react strongly with each other and can splash or burn.",
    "peroxide+acid":
      "Hydrogen peroxide and acids such as vinegar together make peracetic acid, which burns skin, eyes and lungs.",
    "drain+drain": "Two drain cleaners together can react violently, boil and splash.",
  },
  kinds: {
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
  },
  disclaimer:
    "I only go by what the labels say. I'm not a substitute for the label or for Poison Control.",
  why: "Why: from the labels",
  fromLabel: "From the {name} label",
  labelSays: "The label says",
  badgeDanger: "Danger",
  badgeWarning: "Warning",
  badgeCaution: "Caution",
  badgeToxic: "Toxic",
  badgeCorrosive: "Corrosive",
  badgeHealth: "Health hazard",
  badgeIrritant: "Irritant",
  badgeEnvironment: "Environment",
  badgeCheck: "Check label",
  badgeCantConfirm: "Can't confirm",
};

const ES_SAFETY: SafetyStrings = {
  dontUseTogether: "No los use juntos",
  dontMix: "No los mezcle",
  cantConfirm: "No puedo confirmar qué contiene el producto {name}.",
  labelSaysDontMix: "La etiqueta de {name} dice que no se mezcle con otros productos.",
  labelSaysNotWith: "La etiqueta de {product} dice que no se use con {what}.",
  noPrintedDanger:
    "Las etiquetas no muestran ninguna advertencia de peligro, pero los productos de limpieza no se deben mezclar.",
  oneThenOther: "Use uno, enjuague y después use el otro.",
  whichProducts: "¿A qué productos se refiere?",
  nameTwo: "Nombre dos productos de su estante, o añada el producto que busca.",
  exposureHeadline: "Qué hacer, según la etiqueta",
  exposureUnknownProduct: "No sé qué producto fue. Revise su etiqueta.",
  noFirstAidPrinted:
    "No encontré instrucciones de primeros auxilios en esta etiqueta. Revise la etiqueta.",
  firstAidUnsure: "Puede que no haya leído todo el texto de primeros auxilios. Revise la etiqueta.",
  emergency:
    "Si alguien lo tragó, tiene dificultad para respirar o le entró en los ojos: llame ahora a emergencias (911 / 112).",
  poisonControlUS: "Centro de Toxicología de EE. UU. (Poison Control): 1-800-222-1222",
  whichProductWasIt: "¿Qué producto fue?",
  whichOne: "¿Cuál de ellos?",
  firstAidNoRouteMatch:
    "La etiqueta no dice exactamente qué hacer en este caso. Aquí está todo su texto de primeros auxilios.",
  careHeadline: "Tenga cuidado con estos",
  careDangerousPairs: "Nunca los use juntos:",
  careSignalWords: "Estas etiquetas llevan una palabra de peligro o de advertencia:",
  careNothingPrinted:
    "Estas etiquetas no llevan ninguna palabra de peligro ni de advertencia. Aun así, use un producto cada vez y enjuague entre uno y otro.",
  storeApart: "Guárdelos por separado",
  storeNoReaction:
    "Nada en estas etiquetas dice que reaccionen entre sí. Mantenga cada uno cerrado, en su propio envase y fuera del alcance de los niños.",
  infoHeadline: "Esto es lo que dicen estas etiquetas",
  infoNote:
    "Solo me baso en lo que dicen las etiquetas. Use un producto cada vez y enjuague entre uno y otro.",
  onDevice: "Al instante · funciona sin conexión",
  online: "Respondido en línea",
  generalRule: "Regla general, no de una etiqueta",
  contains: "contiene {list}",
  rules: {
    "bleach+acid": "La lejía y los ácidos juntos liberan gas cloro, que daña los pulmones.",
    "bleach+ammonia": "La lejía y el amoníaco juntos liberan gas cloramina, que daña los pulmones.",
    "bleach+alcohol":
      "La lejía y el alcohol juntos pueden formar cloroformo y otros gases nocivos.",
    "bleach+peroxide":
      "La lejía y el agua oxigenada reaccionan con fuerza entre sí y pueden salpicar o quemar.",
    "peroxide+acid":
      "El agua oxigenada y los ácidos, como el vinagre, juntos forman ácido peracético, que quema la piel, los ojos y los pulmones.",
    "drain+drain": "Dos desatascadores juntos pueden reaccionar con violencia, hervir y salpicar.",
  },
  kinds: {
    hypochlorite: "lejía",
    acid: "ácidos",
    ammonia: "amoníaco",
    alcohol: "alcohol",
    hydrogen_peroxide: "agua oxigenada",
    quaternary_ammonium: "desinfectantes",
    solvent: "disolventes",
    pesticide: "pesticidas",
    enzyme_or_surfactant: "detergentes",
    unknown: "otros productos",
    drain_cleaner: "desatascadores",
  },
  disclaimer:
    "Solo me baso en lo que dicen las etiquetas. No sustituyo a la etiqueta ni al Centro de Toxicología.",
  why: "Por qué: según las etiquetas",
  fromLabel: "De la etiqueta de {name}",
  labelSays: "La etiqueta dice",
  badgeDanger: "Peligro",
  badgeWarning: "Atención",
  badgeCaution: "Precaución",
  badgeToxic: "Tóxico",
  badgeCorrosive: "Corrosivo",
  badgeHealth: "Peligro para la salud",
  badgeIrritant: "Irritante",
  badgeEnvironment: "Medio ambiente",
  badgeCheck: "Revise la etiqueta",
  badgeCantConfirm: "No puedo confirmarlo",
};

const NL_SAFETY: SafetyStrings = {
  dontUseTogether: "Gebruik deze niet samen",
  dontMix: "Meng ze niet",
  cantConfirm: "Ik kan niet bevestigen wat er in {name} zit.",
  labelSaysDontMix:
    "Op het etiket van {name} staat dat je het niet met andere producten mag mengen.",
  labelSaysNotWith: "Op het etiket van {product} staat dat je het niet met {what} mag gebruiken.",
  noPrintedDanger:
    "Op deze etiketten staat geen gevarenwaarschuwing, maar schoonmaakmiddelen mag je niet mengen.",
  oneThenOther: "Gebruik het ene, spoel na, en pas dan het andere.",
  whichProducts: "Welke producten bedoel je?",
  nameTwo: "Noem twee producten van je plank, of voeg het product toe dat je bedoelt.",
  exposureHeadline: "Wat je moet doen volgens het etiket",
  exposureUnknownProduct: "Ik weet niet welk product het was. Kijk op het etiket.",
  noFirstAidPrinted: "Ik kon geen eerste-hulptekst op dit etiket vinden. Kijk op het etiket zelf.",
  firstAidUnsure: "Misschien heb ik niet alle eerste-hulptekst gelezen. Kijk op het etiket zelf.",
  emergency:
    "Heeft iemand het ingeslikt, moeite met ademen, of het in de ogen gekregen: bel nu de hulpdiensten (911 / 112).",
  poisonControlUS: "Antigifcentrum in de VS (Poison Control): 1-800-222-1222",
  whichProductWasIt: "Welk product was het?",
  whichOne: "Welke bedoel je?",
  firstAidNoRouteMatch:
    "Het etiket zegt niet precies wat je hierbij moet doen. Hier is alle eerste-hulptekst.",
  careHeadline: "Pas op met deze",
  careDangerousPairs: "Gebruik deze nooit samen:",
  careSignalWords: "Op deze etiketten staat een gevaren- of waarschuwingswoord:",
  careNothingPrinted:
    "Op deze etiketten staat geen gevaren- of waarschuwingswoord. Gebruik toch één product tegelijk en spoel tussendoor na.",
  storeApart: "Bewaar deze apart",
  storeNoReaction:
    "Niets op deze etiketten zegt dat ze met elkaar reageren. Houd elk product dicht, in de eigen fles en buiten bereik van kinderen.",
  infoHeadline: "Dit staat er op deze etiketten",
  infoNote:
    "Ik ga alleen af op wat er op de etiketten staat. Gebruik één product tegelijk en spoel tussendoor na.",
  onDevice: "Direct · werkt offline",
  online: "Online beantwoord",
  generalRule: "Algemene regel, niet van een etiket",
  contains: "bevat {list}",
  rules: {
    "bleach+acid": "Bleek en zuren samen geven chloorgas af, dat schadelijk is voor je longen.",
    "bleach+ammonia":
      "Bleek en ammoniak samen geven chlooramine af, een gas dat schadelijk is voor je longen.",
    "bleach+alcohol":
      "Bleek en alcohol samen kunnen chloroform en andere schadelijke gassen vormen.",
    "bleach+peroxide":
      "Bleek en waterstofperoxide reageren heftig met elkaar en kunnen spatten of brandwonden geven.",
    "peroxide+acid":
      "Waterstofperoxide en zuren zoals azijn vormen samen perazijnzuur, dat brandwonden geeft aan huid, ogen en longen.",
    "drain+drain": "Twee ontstoppers samen kunnen heftig reageren, koken en spatten.",
  },
  kinds: {
    hypochlorite: "bleek",
    acid: "zuren",
    ammonia: "ammoniak",
    alcohol: "alcohol",
    hydrogen_peroxide: "waterstofperoxide",
    quaternary_ammonium: "desinfectiemiddelen",
    solvent: "oplosmiddelen",
    pesticide: "bestrijdingsmiddelen",
    enzyme_or_surfactant: "reinigingsmiddelen",
    unknown: "andere producten",
    drain_cleaner: "ontstoppers",
  },
  disclaimer:
    "Ik ga alleen af op wat er op de etiketten staat. Ik vervang het etiket of een antigifcentrum niet.",
  why: "Waarom: van de etiketten",
  fromLabel: "Van het etiket van {name}",
  labelSays: "Op het etiket staat",
  badgeDanger: "Gevaar",
  badgeWarning: "Waarschuwing",
  badgeCaution: "Voorzichtig",
  badgeToxic: "Giftig",
  badgeCorrosive: "Bijtend",
  badgeHealth: "Gezondheidsgevaar",
  badgeIrritant: "Irriterend",
  badgeEnvironment: "Milieu",
  badgeCheck: "Lees het etiket",
  badgeCantConfirm: "Niet te bevestigen",
};

const FR_SAFETY: SafetyStrings = {
  dontUseTogether: "Ne les utilisez pas ensemble",
  dontMix: "Ne les mélangez pas",
  cantConfirm: "Je ne peux pas confirmer ce que contient le produit {name}.",
  labelSaysDontMix: "L'étiquette de {name} indique de ne pas le mélanger avec d'autres produits.",
  labelSaysNotWith: "L'étiquette de {product} indique de ne pas l'utiliser avec {what}.",
  noPrintedDanger:
    "Ces étiquettes n'affichent aucun avertissement de danger, mais il ne faut pas mélanger les produits ménagers.",
  oneThenOther: "Utilisez l'un, rincez, puis utilisez l'autre.",
  whichProducts: "De quels produits parlez-vous ?",
  nameTwo: "Nommez deux produits de votre étagère, ou ajoutez celui dont vous parlez.",
  exposureHeadline: "Ce que l'étiquette dit de faire",
  exposureUnknownProduct: "Je ne sais pas de quel produit il s'agit. Vérifiez son étiquette.",
  noFirstAidPrinted:
    "Je n'ai pas trouvé de consignes de premiers secours sur cette étiquette. Vérifiez l'étiquette elle-même.",
  firstAidUnsure:
    "Je n'ai peut-être pas lu toutes les consignes de premiers secours. Vérifiez l'étiquette elle-même.",
  emergency:
    "Si quelqu'un l'a avalé, a du mal à respirer ou en a reçu dans les yeux : appelez les secours maintenant (911 / 112).",
  poisonControlUS: "Centre antipoison des États-Unis (Poison Control) : 1-800-222-1222",
  whichProductWasIt: "Quel produit était-ce ?",
  whichOne: "Lequel ?",
  firstAidNoRouteMatch:
    "L'étiquette ne dit pas exactement quoi faire dans ce cas. Voici toutes ses consignes de premiers secours.",
  careHeadline: "Faites attention à ceux-ci",
  careDangerousPairs: "Ne les utilisez jamais ensemble :",
  careSignalWords: "Ces étiquettes portent une mention de danger ou d'avertissement :",
  careNothingPrinted:
    "Ces étiquettes ne portent aucune mention de danger ni d'avertissement. Utilisez quand même un seul produit à la fois et rincez entre les deux.",
  storeApart: "Rangez-les séparément",
  storeNoReaction:
    "Rien sur ces étiquettes n'indique qu'ils réagissent entre eux. Gardez chacun fermé, dans son propre flacon, hors de portée des enfants.",
  infoHeadline: "Voici ce qu'indiquent ces étiquettes",
  infoNote:
    "Je me fie uniquement à ce que disent les étiquettes. Utilisez un seul produit à la fois et rincez entre les deux.",
  onDevice: "Instantané · fonctionne hors ligne",
  online: "Réponse en ligne",
  generalRule: "Règle générale, pas tirée d'une étiquette",
  contains: "contient {list}",
  rules: {
    "bleach+acid":
      "L'eau de Javel et les acides ensemble dégagent du chlore gazeux, qui abîme les poumons.",
    "bleach+ammonia":
      "L'eau de Javel et l'ammoniaque ensemble dégagent de la chloramine, un gaz qui abîme les poumons.",
    "bleach+alcohol":
      "L'eau de Javel et l'alcool ensemble peuvent former du chloroforme et d'autres gaz nocifs.",
    "bleach+peroxide":
      "L'eau de Javel et l'eau oxygénée réagissent fortement entre elles et peuvent éclabousser ou brûler.",
    "peroxide+acid":
      "L'eau oxygénée et les acides comme le vinaigre forment ensemble de l'acide peracétique, qui brûle la peau, les yeux et les poumons.",
    "drain+drain": "Deux déboucheurs ensemble peuvent réagir violemment, bouillir et éclabousser.",
  },
  kinds: {
    hypochlorite: "eau de Javel",
    acid: "acides",
    ammonia: "ammoniaque",
    alcohol: "alcool",
    hydrogen_peroxide: "eau oxygénée",
    quaternary_ammonium: "désinfectants",
    solvent: "solvants",
    pesticide: "pesticides",
    enzyme_or_surfactant: "détergents",
    unknown: "autres produits",
    drain_cleaner: "déboucheurs",
  },
  disclaimer:
    "Je me fie uniquement à ce que disent les étiquettes. Je ne remplace ni l'étiquette ni un centre antipoison.",
  why: "Pourquoi : d'après les étiquettes",
  fromLabel: "De l'étiquette de {name}",
  labelSays: "L'étiquette dit",
  badgeDanger: "Danger",
  badgeWarning: "Attention",
  badgeCaution: "Prudence",
  badgeToxic: "Toxique",
  badgeCorrosive: "Corrosif",
  badgeHealth: "Danger pour la santé",
  badgeIrritant: "Irritant",
  badgeEnvironment: "Environnement",
  badgeCheck: "Lisez l'étiquette",
  badgeCantConfirm: "Impossible à confirmer",
};

const DE_SAFETY: SafetyStrings = {
  dontUseTogether: "Nicht zusammen verwenden",
  dontMix: "Nicht mischen",
  cantConfirm: "Ich kann nicht bestätigen, was im Produkt {name} enthalten ist.",
  labelSaysDontMix:
    "Auf dem Etikett von {name} steht, dass es nicht mit anderen Produkten gemischt werden darf.",
  labelSaysNotWith:
    "Auf dem Etikett von {product} steht, dass es nicht zusammen mit diesen verwendet werden darf: {what}.",
  noPrintedDanger:
    "Auf diesen Etiketten steht kein Gefahrenhinweis, aber Reinigungsmittel sollte man nicht mischen.",
  oneThenOther: "Erst das eine verwenden, abspülen, dann das andere.",
  whichProducts: "Welche Produkte meinen Sie?",
  nameTwo: "Nennen Sie zwei Produkte aus Ihrem Regal oder fügen Sie das gemeinte Produkt hinzu.",
  exposureHeadline: "Was das Etikett sagt",
  exposureUnknownProduct: "Ich weiß nicht, welches Produkt es war. Lesen Sie das Etikett.",
  noFirstAidPrinted:
    "Ich habe auf diesem Etikett keine Erste-Hilfe-Hinweise gefunden. Lesen Sie das Etikett selbst.",
  firstAidUnsure:
    "Möglicherweise habe ich nicht alle Erste-Hilfe-Hinweise gelesen. Lesen Sie das Etikett selbst.",
  emergency:
    "Wenn jemand es verschluckt hat, schlecht Luft bekommt oder es in die Augen bekommen hat: Rufen Sie jetzt den Notruf (911 / 112).",
  poisonControlUS: "Giftnotruf der USA (Poison Control): 1-800-222-1222",
  whichProductWasIt: "Welches Produkt war es?",
  whichOne: "Welches davon?",
  firstAidNoRouteMatch:
    "Das Etikett sagt nicht genau, was in diesem Fall zu tun ist. Hier sind alle Erste-Hilfe-Hinweise.",
  careHeadline: "Vorsicht bei diesen",
  careDangerousPairs: "Niemals zusammen verwenden:",
  careSignalWords: "Diese Etiketten tragen ein Signalwort für Gefahr oder Warnung:",
  careNothingPrinted:
    "Auf diesen Etiketten steht kein Signalwort für Gefahr oder Warnung. Verwenden Sie trotzdem immer nur ein Produkt und spülen Sie dazwischen ab.",
  storeApart: "Getrennt aufbewahren",
  storeNoReaction:
    "Nichts auf diesen Etiketten sagt, dass sie miteinander reagieren. Bewahren Sie jedes Produkt verschlossen in der eigenen Flasche und außer Reichweite von Kindern auf.",
  infoHeadline: "Das steht auf diesen Etiketten",
  infoNote:
    "Ich richte mich nur nach dem, was auf den Etiketten steht. Verwenden Sie immer nur ein Produkt und spülen Sie dazwischen ab.",
  onDevice: "Sofort · funktioniert offline",
  online: "Online beantwortet",
  generalRule: "Allgemeine Regel, nicht vom Etikett",
  contains: "enthält {list}",
  rules: {
    "bleach+acid": "Bleichmittel und Säuren setzen zusammen Chlorgas frei, das die Lunge schädigt.",
    "bleach+ammonia":
      "Bleichmittel und Ammoniak setzen zusammen Chloramin frei, ein Gas, das die Lunge schädigt.",
    "bleach+alcohol":
      "Bleichmittel und Alkohol können zusammen Chloroform und andere schädliche Gase bilden.",
    "bleach+peroxide":
      "Bleichmittel und Wasserstoffperoxid reagieren heftig miteinander und können spritzen oder verätzen.",
    "peroxide+acid":
      "Wasserstoffperoxid und Säuren wie Essig bilden zusammen Peressigsäure, die Haut, Augen und Lunge verätzt.",
    "drain+drain": "Zwei Abflussreiniger zusammen können heftig reagieren, aufkochen und spritzen.",
  },
  kinds: {
    hypochlorite: "Bleichmittel",
    acid: "Säuren",
    ammonia: "Ammoniak",
    alcohol: "Alkohol",
    hydrogen_peroxide: "Wasserstoffperoxid",
    quaternary_ammonium: "Desinfektionsmittel",
    solvent: "Lösungsmittel",
    pesticide: "Pestizide",
    enzyme_or_surfactant: "Reinigungsmittel",
    unknown: "andere Produkte",
    drain_cleaner: "Abflussreiniger",
  },
  disclaimer:
    "Ich richte mich nur nach dem, was auf den Etiketten steht. Ich ersetze weder das Etikett noch den Giftnotruf.",
  why: "Warum: von den Etiketten",
  fromLabel: "Vom Etikett von {name}",
  labelSays: "Auf dem Etikett steht",
  badgeDanger: "Gefahr",
  badgeWarning: "Achtung",
  badgeCaution: "Vorsicht",
  badgeToxic: "Giftig",
  badgeCorrosive: "Ätzend",
  badgeHealth: "Gesundheitsgefahr",
  badgeIrritant: "Reizend",
  badgeEnvironment: "Umwelt",
  badgeCheck: "Etikett prüfen",
  badgeCantConfirm: "Nicht bestätigt",
};

const EN_UI: UiStrings = {
  name: "English",
  short: "EN",
  askTitle: "Ask about your shelf",
  hint: "Pick a question below, or type or speak your own, in any language.",
  placeholder: "Ask about your products",
  yourQuestion: "Your question",
  ask: "Ask",
  checking: "Checking…",
  suggested: "Suggested questions",
  pairQuestion: "Can I use the {a} and the {b} together?",
  skinQuestion: "What do I do if the {a} gets on someone's skin?",
  careQuestion: "Anything on this shelf I should be careful with?",
  storeQuestion: "Which of these shouldn't be stored together?",
  itWas: "It was the {name}.",
  pairAnd: "{a} and {b}",
  with: "with",
  printed: "Printed: {word}",
  showAll: "Show all {n} label lines",
  showOne: "Show the other label line",
  seeLabelPhoto: "See the photo of the {name} label",
  notOnShelf: "Not on your shelf",
  labelCap: "Label",
  translatedOnDevice: "Translated on your device",
  translatedFromLabel: "Translated from the label",
  call911: "Call 911",
  call112: "Call 112",
  callPoison: "Call Poison Control",
  readAloud: "Read aloud",
  stopReading: "Stop reading",
  noVoice: "No {language} voice on this device",
  labelNotRead: "Label text not read aloud",
  speak: "Speak your question",
  stopListening: "Stop listening",
  listening: "Listening…",
  languageChip: "Answer language: {language}",
  switched: "Switched to {language}",
  browserSpeech: "Voice uses your browser's speech service",
  earlier: "Earlier answer: {label}",
  clear: "Clear",
  askingAbout: "Asking about",
  answers: "Answers",
  deviceDownloadable: "Answers work on this device, offline, once Chrome has its built-in model.",
  deviceGet: "Get on-device answers",
  deviceDownloading: "Getting the on-device model",
  deviceReady: "Answers stay on this device.",
  warming: "Getting ready… (first time only)",
  tabShelf: "Shelf",
  tabAsk: "Ask",
  screensNav: "Screens",
  samples: "Samples",
  sampleUs: "US sample shelf",
  sampleNl: "Dutch sample shelf",
  samplesMissing: "The sample shelves aren't included in this copy of the app.",
  emptyTitle: "Your cleaning shelf is empty",
  emptyLede:
    "Take two photos of each product: the front and the back label. I read each label once, then answer from what's printed on it.",
  addProduct: "Add a product",
  whichSample: "Which sample shelf?",
  trySample: "Try a sample shelf",
  shelfTitle: "Your cleaning shelf",
  productsOne: "1 product",
  productsMany: "{n} products",
  countSelected: "{products}, {n} selected",
  countSaved: "{products}, saved on this device",
  hintTap: "Tap products to ask about them together.",
  hintSelect: "Select products to ask about them together.",
  storageFull:
    "This browser's storage is full, so the shelf may not be saved. Remove a product to make room.",
  askAboutThese: "Ask about these ({n})",
  askAboutShelf: "Ask about your shelf",
  moreFor: "More for {name}",
  remove: "Remove",
  removeName: "Remove {name}",
  cancel: "Cancel",
  addLede:
    "Two photos: the front, then the back label with the warnings and first aid. Hold it flat, in good light.",
  photoFront: "Front",
  photoFrontHint: "The whole bottle",
  photoBack: "Back label",
  photoBackHint: "Warnings and first aid",
  photoAlt: "{label} photo",
  photoAdded: "{label} added",
  retake: "Retake",
  readingLabel: "Reading the label…",
  aboutSeconds: "about {n} s",
  needsInternetOnce: "This needs the internet, once per product.",
  offlineAdd:
    "You're offline. Reading a new label needs the internet, but your shelf, questions and first aid still work.",
  alreadyOnShelf: "Already on your shelf",
  looksLike: "This looks like the {name} you added before.",
  replace: "Replace",
  keepBoth: "Keep both",
  tryAgain: "Try again",
  readLabel: "Read the label",
  takeBoth: "Take both photos to continue.",
  nowFront: "Now the front.",
  nowBack: "Now the back label.",
  backToShelf: "Back to shelf",
  scanOffline: "Reading a label needs the internet. Try again when you're online.",
  scanPaused: "Reading labels is paused right now. Try again later.",
  scanFailed: "I couldn't read that label. Try again with the back label flat and in focus.",
  somethingWrong: "Something went wrong.",
};

export const LOCALES: Readonly<Record<AnswerLang, Locale>> = {
  en: { lang: "en", tag: "en-US", reviewed: true, safety: EN_SAFETY, ui: EN_UI },
  es: {
    lang: "es",
    tag: "es-ES",
    reviewed: true,
    safety: ES_SAFETY,
    ui: {
      name: "Español",
      short: "ES",
      askTitle: "Pregunte sobre su estante",
      hint: "Elija una pregunta abajo, o escriba o diga la suya, en cualquier idioma.",
      placeholder: "Pregunte sobre sus productos",
      yourQuestion: "Su pregunta",
      ask: "Preguntar",
      checking: "Comprobando…",
      suggested: "Preguntas sugeridas",
      pairQuestion: "¿Puedo usar {a} y {b} juntos?",
      skinQuestion: "¿Qué hago si {a} le cae en la piel a alguien?",
      careQuestion: "¿Hay algo en este estante con lo que deba tener cuidado?",
      storeQuestion: "¿Cuáles de estos no se deben guardar juntos?",
      itWas: "Era {name}.",
      pairAnd: "{a} y {b}",
      with: "con",
      printed: "Impreso: {word}",
      showAll: "Ver las {n} líneas de la etiqueta",
      showOne: "Ver la otra línea de la etiqueta",
      seeLabelPhoto: "Ver la foto de la etiqueta de {name}",
      notOnShelf: "No está en su estante",
      labelCap: "Etiqueta",
      translatedOnDevice: "Traducido en su dispositivo",
      translatedFromLabel: "Traducción de la etiqueta",
      call911: "Llamar al 911",
      call112: "Llamar al 112",
      callPoison: "Llamar a Poison Control",
      readAloud: "Leer en voz alta",
      stopReading: "Dejar de leer",
      noVoice: "No hay voz para {language} en este dispositivo",
      labelNotRead: "El texto de la etiqueta no se lee en voz alta",
      speak: "Diga su pregunta",
      stopListening: "Dejar de escuchar",
      listening: "Escuchando…",
      languageChip: "Idioma de la respuesta: {language}",
      switched: "Cambiado a {language}",
      browserSpeech: "La voz usa el servicio de voz de su navegador",
      earlier: "Respuesta anterior: {label}",
      clear: "Quitar",
      askingAbout: "Pregunta sobre",
      answers: "Respuestas",
      deviceDownloadable:
        "Las respuestas funcionan en este dispositivo, sin conexión, cuando Chrome tenga su modelo integrado.",
      deviceGet: "Obtener respuestas en el dispositivo",
      deviceDownloading: "Descargando el modelo del dispositivo",
      deviceReady: "Las respuestas se quedan en este dispositivo.",
      warming: "Preparando… (solo la primera vez)",
      tabShelf: "Estante",
      tabAsk: "Preguntar",
      screensNav: "Pantallas",
      samples: "Ejemplos",
      sampleUs: "Estante de ejemplo (EE. UU.)",
      sampleNl: "Estante de ejemplo (Países Bajos)",
      samplesMissing: "Los estantes de ejemplo no están incluidos en esta copia de la aplicación.",
      emptyTitle: "Su estante de limpieza está vacío",
      emptyLede:
        "Tome dos fotos de cada producto: el frente y la etiqueta trasera. Leo cada etiqueta una vez y luego respondo según lo que tiene impreso.",
      addProduct: "Añadir un producto",
      whichSample: "¿Qué estante de ejemplo?",
      trySample: "Probar un estante de ejemplo",
      shelfTitle: "Su estante de limpieza",
      productsOne: "1 producto",
      productsMany: "{n} productos",
      countSelected: "{products}, {n} seleccionados",
      countSaved: "{products}, guardados en este dispositivo",
      hintTap: "Toque los productos para preguntar por ellos juntos.",
      hintSelect: "Seleccione productos para preguntar por ellos juntos.",
      storageFull:
        "El almacenamiento de este navegador está lleno, así que puede que el estante no se guarde. Quite un producto para hacer sitio.",
      askAboutThese: "Preguntar por estos ({n})",
      askAboutShelf: "Preguntar sobre su estante",
      moreFor: "Más opciones para {name}",
      remove: "Quitar",
      removeName: "Quitar {name}",
      cancel: "Cancelar",
      addLede:
        "Dos fotos: el frente y luego la etiqueta trasera con las advertencias y los primeros auxilios. Manténgalo plano y con buena luz.",
      photoFront: "Frente",
      photoFrontHint: "El envase entero",
      photoBack: "Etiqueta trasera",
      photoBackHint: "Advertencias y primeros auxilios",
      photoAlt: "Foto: {label}",
      photoAdded: "{label}: añadida",
      retake: "Repetir",
      readingLabel: "Leyendo la etiqueta…",
      aboutSeconds: "unos {n} s",
      needsInternetOnce: "Esto necesita internet, una vez por producto.",
      offlineAdd:
        "No tiene conexión. Leer una etiqueta nueva necesita internet, pero su estante, las preguntas y los primeros auxilios siguen funcionando.",
      alreadyOnShelf: "Ya está en su estante",
      looksLike: "Parece el producto «{name}» que añadió antes.",
      replace: "Reemplazar",
      keepBoth: "Conservar ambos",
      tryAgain: "Intentar de nuevo",
      readLabel: "Leer la etiqueta",
      takeBoth: "Tome las dos fotos para continuar.",
      nowFront: "Ahora el frente.",
      nowBack: "Ahora la etiqueta trasera.",
      backToShelf: "Volver al estante",
      scanOffline: "Leer una etiqueta necesita internet. Inténtelo de nuevo cuando tenga conexión.",
      scanPaused: "La lectura de etiquetas está en pausa ahora mismo. Inténtelo más tarde.",
      scanFailed:
        "No pude leer esa etiqueta. Inténtelo de nuevo con la etiqueta trasera plana y enfocada.",
      somethingWrong: "Algo salió mal.",
    },
  },
  nl: {
    lang: "nl",
    tag: "nl-NL",
    reviewed: true,
    safety: NL_SAFETY,
    ui: {
      name: "Nederlands",
      short: "NL",
      askTitle: "Vraag iets over je plank",
      hint: "Kies hieronder een vraag, of typ of zeg je eigen vraag, in elke taal.",
      placeholder: "Vraag iets over je producten",
      yourQuestion: "Je vraag",
      ask: "Vraag",
      checking: "Bezig…",
      suggested: "Voorgestelde vragen",
      pairQuestion: "Mag ik de {a} en de {b} samen gebruiken?",
      skinQuestion: "Wat moet ik doen als de {a} op iemands huid komt?",
      careQuestion: "Moet ik ergens op letten op deze plank?",
      storeQuestion: "Welke van deze mag ik niet samen bewaren?",
      itWas: "Het was de {name}.",
      pairAnd: "{a} en {b}",
      with: "met",
      printed: "Gedrukt: {word}",
      showAll: "Toon alle {n} regels van het etiket",
      showOne: "Toon de andere regel van het etiket",
      seeLabelPhoto: "Bekijk de foto van het etiket van {name}",
      notOnShelf: "Staat niet op je plank",
      labelCap: "Etiket",
      translatedOnDevice: "Vertaald op je apparaat",
      translatedFromLabel: "Vertaling van het etiket",
      call911: "Bel 911",
      call112: "Bel 112",
      callPoison: "Bel Poison Control (VS)",
      readAloud: "Voorlezen",
      stopReading: "Stop met voorlezen",
      noVoice: "Geen stem voor {language} op dit apparaat",
      labelNotRead: "Etikettekst niet voorgelezen",
      speak: "Spreek je vraag in",
      stopListening: "Stop met luisteren",
      listening: "Ik luister…",
      languageChip: "Taal van het antwoord: {language}",
      switched: "Overgeschakeld naar {language}",
      browserSpeech: "Spraak gebruikt de spraakdienst van je browser",
      earlier: "Eerder antwoord: {label}",
      clear: "Wissen",
      askingAbout: "Vraag over",
      answers: "Antwoorden",
      deviceDownloadable:
        "Antwoorden werken op dit apparaat, offline, zodra Chrome het ingebouwde model heeft.",
      deviceGet: "Antwoorden op dit apparaat",
      deviceDownloading: "Het model wordt gedownload",
      deviceReady: "Antwoorden blijven op dit apparaat.",
      warming: "Even geduld… (alleen de eerste keer)",
      tabShelf: "Plank",
      tabAsk: "Vragen",
      screensNav: "Schermen",
      samples: "Voorbeelden",
      sampleUs: "Voorbeeldplank (VS)",
      sampleNl: "Voorbeeldplank (Nederland)",
      samplesMissing: "De voorbeeldplanken zitten niet in deze versie van de app.",
      emptyTitle: "Je schoonmaakplank is leeg",
      emptyLede:
        "Maak twee foto's van elk product: de voorkant en het etiket op de achterkant. Ik lees elk etiket één keer en antwoord daarna op basis van wat erop staat.",
      addProduct: "Product toevoegen",
      whichSample: "Welke voorbeeldplank?",
      trySample: "Probeer een voorbeeldplank",
      shelfTitle: "Je schoonmaakplank",
      productsOne: "1 product",
      productsMany: "{n} producten",
      countSelected: "{products}, {n} geselecteerd",
      countSaved: "{products}, bewaard op dit apparaat",
      hintTap: "Tik op producten om er samen iets over te vragen.",
      hintSelect: "Selecteer producten om er samen iets over te vragen.",
      storageFull:
        "De opslag van deze browser is vol, dus de plank wordt misschien niet bewaard. Verwijder een product om ruimte te maken.",
      askAboutThese: "Vraag over deze ({n})",
      askAboutShelf: "Vraag iets over je plank",
      moreFor: "Meer voor {name}",
      remove: "Verwijderen",
      removeName: "{name} verwijderen",
      cancel: "Annuleren",
      addLede:
        "Twee foto's: de voorkant, dan het etiket op de achterkant met de waarschuwingen en eerste hulp. Houd het plat, in goed licht.",
      photoFront: "Voorkant",
      photoFrontHint: "De hele fles",
      photoBack: "Achteretiket",
      photoBackHint: "Waarschuwingen en eerste hulp",
      photoAlt: "Foto: {label}",
      photoAdded: "{label} toegevoegd",
      retake: "Opnieuw",
      readingLabel: "Etiket lezen…",
      aboutSeconds: "ongeveer {n} s",
      needsInternetOnce: "Hiervoor is internet nodig, één keer per product.",
      offlineAdd:
        "Je bent offline. Voor een nieuw etiket is internet nodig, maar je plank, vragen en eerste hulp werken gewoon.",
      alreadyOnShelf: "Staat al op je plank",
      looksLike: "Dit lijkt op ‘{name}’ dat je eerder hebt toegevoegd.",
      replace: "Vervangen",
      keepBoth: "Allebei houden",
      tryAgain: "Opnieuw proberen",
      readLabel: "Etiket lezen",
      takeBoth: "Maak beide foto's om verder te gaan.",
      nowFront: "Nu de voorkant.",
      nowBack: "Nu het achteretiket.",
      backToShelf: "Terug naar plank",
      scanOffline:
        "Voor het lezen van een etiket is internet nodig. Probeer het opnieuw als je online bent.",
      scanPaused: "Etiketten lezen is nu even gepauzeerd. Probeer het later opnieuw.",
      scanFailed:
        "Ik kon dat etiket niet lezen. Probeer het opnieuw met het achteretiket plat en scherp.",
      somethingWrong: "Er ging iets mis.",
    },
  },
  fr: {
    lang: "fr",
    tag: "fr-FR",
    reviewed: true,
    safety: FR_SAFETY,
    ui: {
      name: "Français",
      short: "FR",
      askTitle: "Posez une question sur votre étagère",
      hint: "Choisissez une question ci-dessous, ou écrivez ou dites la vôtre, dans n'importe quelle langue.",
      placeholder: "Posez une question sur vos produits",
      yourQuestion: "Votre question",
      ask: "Demander",
      checking: "Vérification…",
      suggested: "Questions suggérées",
      pairQuestion: "Est-ce que je peux utiliser {a} et {b} ensemble ?",
      skinQuestion: "Que dois-je faire si {a} touche la peau de quelqu'un ?",
      careQuestion: "Y a-t-il quelque chose sur cette étagère avec lequel faire attention ?",
      storeQuestion: "Lesquels de ces produits ne faut-il pas ranger ensemble ?",
      itWas: "C'était {name}.",
      pairAnd: "{a} et {b}",
      with: "avec",
      printed: "Imprimé : {word}",
      showAll: "Voir les {n} lignes de l'étiquette",
      showOne: "Voir l'autre ligne de l'étiquette",
      seeLabelPhoto: "Voir la photo de l'étiquette de {name}",
      notOnShelf: "Pas sur votre étagère",
      labelCap: "Étiquette",
      translatedOnDevice: "Traduit sur votre appareil",
      translatedFromLabel: "Traduction de l'étiquette",
      call911: "Appeler le 911",
      call112: "Appeler le 112",
      callPoison: "Appeler Poison Control (USA)",
      readAloud: "Lire à voix haute",
      stopReading: "Arrêter la lecture",
      noVoice: "Aucune voix pour {language} sur cet appareil",
      labelNotRead: "Texte de l'étiquette non lu à voix haute",
      speak: "Dites votre question",
      stopListening: "Arrêter l'écoute",
      listening: "J'écoute…",
      languageChip: "Langue de la réponse : {language}",
      switched: "Passé en {language}",
      browserSpeech: "La voix utilise le service vocal de votre navigateur",
      earlier: "Réponse précédente : {label}",
      clear: "Effacer",
      askingAbout: "Question sur",
      answers: "Réponses",
      deviceDownloadable:
        "Les réponses fonctionnent sur cet appareil, hors ligne, dès que Chrome a son modèle intégré.",
      deviceGet: "Réponses sur l'appareil",
      deviceDownloading: "Téléchargement du modèle",
      deviceReady: "Les réponses restent sur cet appareil.",
      warming: "Préparation… (la première fois seulement)",
      tabShelf: "Étagère",
      tabAsk: "Question",
      screensNav: "Écrans",
      samples: "Exemples",
      sampleUs: "Étagère d'exemple (États-Unis)",
      sampleNl: "Étagère d'exemple (Pays-Bas)",
      samplesMissing:
        "Les étagères d'exemple ne sont pas incluses dans cette copie de l'application.",
      emptyTitle: "Votre étagère de produits ménagers est vide",
      emptyLede:
        "Prenez deux photos de chaque produit : l'avant et l'étiquette arrière. Je lis chaque étiquette une fois, puis je réponds d'après ce qui y est imprimé.",
      addProduct: "Ajouter un produit",
      whichSample: "Quelle étagère d'exemple ?",
      trySample: "Essayer une étagère d'exemple",
      shelfTitle: "Votre étagère de produits ménagers",
      productsOne: "1 produit",
      productsMany: "{n} produits",
      countSelected: "{products}, {n} sélectionnés",
      countSaved: "{products}, enregistrés sur cet appareil",
      hintTap: "Touchez des produits pour poser une question sur eux ensemble.",
      hintSelect: "Sélectionnez des produits pour poser une question sur eux ensemble.",
      storageFull:
        "Le stockage de ce navigateur est plein : l'étagère risque de ne pas être enregistrée. Retirez un produit pour faire de la place.",
      askAboutThese: "Question sur ceux-ci ({n})",
      askAboutShelf: "Posez une question sur votre étagère",
      moreFor: "Plus d'options pour {name}",
      remove: "Retirer",
      removeName: "Retirer {name}",
      cancel: "Annuler",
      addLede:
        "Deux photos : l'avant, puis l'étiquette arrière avec les avertissements et les premiers secours. Tenez-le à plat, sous une bonne lumière.",
      photoFront: "Avant",
      photoFrontHint: "Le flacon entier",
      photoBack: "Étiquette arrière",
      photoBackHint: "Avertissements et premiers secours",
      photoAlt: "Photo : {label}",
      photoAdded: "{label} : ajoutée",
      retake: "Reprendre",
      readingLabel: "Lecture de l'étiquette…",
      aboutSeconds: "environ {n} s",
      needsInternetOnce: "Cela nécessite Internet, une fois par produit.",
      offlineAdd:
        "Vous êtes hors ligne. Lire une nouvelle étiquette nécessite Internet, mais votre étagère, les questions et les premiers secours fonctionnent toujours.",
      alreadyOnShelf: "Déjà sur votre étagère",
      looksLike: "Cela ressemble au produit « {name} » que vous avez déjà ajouté.",
      replace: "Remplacer",
      keepBoth: "Garder les deux",
      tryAgain: "Réessayer",
      readLabel: "Lire l'étiquette",
      takeBoth: "Prenez les deux photos pour continuer.",
      nowFront: "Maintenant l'avant.",
      nowBack: "Maintenant l'étiquette arrière.",
      backToShelf: "Retour à l'étagère",
      scanOffline: "Lire une étiquette nécessite Internet. Réessayez quand vous serez en ligne.",
      scanPaused: "La lecture des étiquettes est en pause pour le moment. Réessayez plus tard.",
      scanFailed:
        "Je n'ai pas pu lire cette étiquette. Réessayez avec l'étiquette arrière à plat et nette.",
      somethingWrong: "Un problème est survenu.",
    },
  },
  de: {
    lang: "de",
    tag: "de-DE",
    reviewed: true,
    safety: DE_SAFETY,
    ui: {
      name: "Deutsch",
      short: "DE",
      askTitle: "Fragen zu Ihrem Regal",
      hint: "Wählen Sie unten eine Frage, oder tippen oder sprechen Sie Ihre eigene, in jeder Sprache.",
      placeholder: "Fragen zu Ihren Produkten",
      yourQuestion: "Ihre Frage",
      ask: "Fragen",
      checking: "Wird geprüft…",
      suggested: "Vorgeschlagene Fragen",
      pairQuestion: "Darf ich {a} und {b} zusammen verwenden?",
      skinQuestion: "Was soll ich tun, wenn {a} auf die Haut kommt?",
      careQuestion: "Muss ich bei etwas in diesem Regal vorsichtig sein?",
      storeQuestion: "Welche davon sollte man nicht zusammen aufbewahren?",
      itWas: "Es war {name}.",
      pairAnd: "{a} und {b}",
      with: "mit",
      printed: "Aufgedruckt: {word}",
      showAll: "Alle {n} Zeilen des Etiketts zeigen",
      showOne: "Die andere Zeile des Etiketts zeigen",
      seeLabelPhoto: "Foto des Etiketts von {name} ansehen",
      notOnShelf: "Nicht in Ihrem Regal",
      labelCap: "Etikett",
      translatedOnDevice: "Auf Ihrem Gerät übersetzt",
      translatedFromLabel: "Übersetzung vom Etikett",
      call911: "911 anrufen",
      call112: "112 anrufen",
      callPoison: "Poison Control (USA) anrufen",
      readAloud: "Vorlesen",
      stopReading: "Vorlesen beenden",
      noVoice: "Keine Stimme für {language} auf diesem Gerät",
      labelNotRead: "Etikett-Text wird nicht vorgelesen",
      speak: "Frage sprechen",
      stopListening: "Zuhören beenden",
      listening: "Ich höre zu…",
      languageChip: "Sprache der Antwort: {language}",
      switched: "Auf {language} umgestellt",
      browserSpeech: "Die Spracheingabe nutzt den Sprachdienst Ihres Browsers",
      earlier: "Frühere Antwort: {label}",
      clear: "Leeren",
      askingAbout: "Frage zu",
      answers: "Antworten",
      deviceDownloadable:
        "Antworten funktionieren auf diesem Gerät offline, sobald Chrome sein integriertes Modell hat.",
      deviceGet: "Antworten auf dem Gerät",
      deviceDownloading: "Das Modell wird geladen",
      deviceReady: "Antworten bleiben auf diesem Gerät.",
      warming: "Wird vorbereitet… (nur beim ersten Mal)",
      tabShelf: "Regal",
      tabAsk: "Fragen",
      screensNav: "Ansichten",
      samples: "Beispiele",
      sampleUs: "Beispielregal (USA)",
      sampleNl: "Beispielregal (Niederlande)",
      samplesMissing: "Die Beispielregale sind in dieser Version der App nicht enthalten.",
      emptyTitle: "Ihr Putzmittelregal ist leer",
      emptyLede:
        "Machen Sie zwei Fotos von jedem Produkt: die Vorderseite und das Etikett auf der Rückseite. Ich lese jedes Etikett einmal und antworte dann nach dem, was darauf steht.",
      addProduct: "Produkt hinzufügen",
      whichSample: "Welches Beispielregal?",
      trySample: "Beispielregal ausprobieren",
      shelfTitle: "Ihr Putzmittelregal",
      productsOne: "1 Produkt",
      productsMany: "{n} Produkte",
      countSelected: "{products}, {n} ausgewählt",
      countSaved: "{products}, auf diesem Gerät gespeichert",
      hintTap: "Tippen Sie auf Produkte, um zu ihnen zusammen zu fragen.",
      hintSelect: "Wählen Sie Produkte aus, um zu ihnen zusammen zu fragen.",
      storageFull:
        "Der Speicher dieses Browsers ist voll, daher wird das Regal eventuell nicht gespeichert. Entfernen Sie ein Produkt, um Platz zu schaffen.",
      askAboutThese: "Zu diesen fragen ({n})",
      askAboutShelf: "Fragen zu Ihrem Regal",
      moreFor: "Mehr zu {name}",
      remove: "Entfernen",
      removeName: "{name} entfernen",
      cancel: "Abbrechen",
      addLede:
        "Zwei Fotos: die Vorderseite, dann das Rückseitenetikett mit den Warnhinweisen und der Ersten Hilfe. Flach halten, bei gutem Licht.",
      photoFront: "Vorderseite",
      photoFrontHint: "Die ganze Flasche",
      photoBack: "Rückseitenetikett",
      photoBackHint: "Warnhinweise und Erste Hilfe",
      photoAlt: "Foto: {label}",
      photoAdded: "{label} hinzugefügt",
      retake: "Neu aufnehmen",
      readingLabel: "Etikett wird gelesen…",
      aboutSeconds: "etwa {n} s",
      needsInternetOnce: "Dafür ist Internet nötig, einmal pro Produkt.",
      offlineAdd:
        "Sie sind offline. Zum Lesen eines neuen Etiketts ist Internet nötig, aber Ihr Regal, Fragen und Erste Hilfe funktionieren weiterhin.",
      alreadyOnShelf: "Schon in Ihrem Regal",
      looksLike: "Das sieht aus wie „{name}“, das Sie schon hinzugefügt haben.",
      replace: "Ersetzen",
      keepBoth: "Beide behalten",
      tryAgain: "Erneut versuchen",
      readLabel: "Etikett lesen",
      takeBoth: "Machen Sie beide Fotos, um fortzufahren.",
      nowFront: "Jetzt die Vorderseite.",
      nowBack: "Jetzt das Rückseitenetikett.",
      backToShelf: "Zurück zum Regal",
      scanOffline:
        "Zum Lesen eines Etiketts ist Internet nötig. Versuchen Sie es erneut, wenn Sie online sind.",
      scanPaused: "Das Lesen von Etiketten ist gerade pausiert. Versuchen Sie es später erneut.",
      scanFailed:
        "Ich konnte dieses Etikett nicht lesen. Versuchen Sie es erneut, mit dem Rückseitenetikett flach und scharf.",
      somethingWrong: "Etwas ist schiefgelaufen.",
    },
  },
  zh: {
    lang: "zh",
    tag: "zh-CN",
    reviewed: false,
    safety: null,
    ui: {
      name: "中文",
      short: "中",
      askTitle: "询问你的清洁用品",
      hint: "选择下面的问题，或用任何语言输入或说出你的问题。",
      placeholder: "询问你的产品",
      yourQuestion: "你的问题",
      ask: "提问",
      checking: "正在检查…",
      suggested: "推荐问题",
      pairQuestion: "我可以把 {a} 和 {b} 一起用吗？",
      skinQuestion: "如果 {a} 沾到皮肤上，我该怎么办？",
      careQuestion: "这些产品里有什么需要特别小心的？",
      storeQuestion: "这些产品里哪些不应该放在一起存放？",
      itWas: "是 {name}。",
      pairAnd: "{a} 和 {b}",
      with: "和",
      printed: "标签印有：{word}",
      showAll: "显示全部 {n} 行标签文字",
      showOne: "显示另一行标签文字",
      seeLabelPhoto: "查看 {name} 标签的照片",
      notOnShelf: "不在你的清洁用品中",
      labelCap: "标签",
      translatedOnDevice: "在你的设备上翻译",
      translatedFromLabel: "标签上的翻译",
      call911: "拨打 911",
      call112: "拨打 112",
      callPoison: "拨打 Poison Control（美国）",
      readAloud: "朗读",
      stopReading: "停止朗读",
      noVoice: "此设备上没有{language}语音",
      labelNotRead: "标签文字未朗读",
      speak: "说出你的问题",
      stopListening: "停止聆听",
      listening: "正在聆听…",
      languageChip: "回答语言：{language}",
      switched: "已切换到{language}",
      browserSpeech: "语音输入使用浏览器的语音服务",
      earlier: "之前的回答：{label}",
      clear: "清除",
      askingAbout: "询问的产品",
      answers: "回答",
      deviceDownloadable: "Chrome 下载内置模型后，回答可在此设备上离线使用。",
      deviceGet: "在设备上回答",
      deviceDownloading: "正在下载设备上的模型",
      deviceReady: "回答保留在此设备上。",
      warming: "准备中…（仅第一次）",
      tabShelf: "我的用品",
      tabAsk: "提问",
      screensNav: "页面",
      samples: "示例",
      sampleUs: "美国示例用品",
      sampleNl: "荷兰示例用品",
      samplesMissing: "此版本的应用不含示例用品。",
      emptyTitle: "你的清洁用品清单是空的",
      emptyLede:
        "为每个产品拍两张照片：正面和背面标签。每个标签只读取一次，之后根据标签上印的内容回答。",
      addProduct: "添加产品",
      whichSample: "选择哪组示例？",
      trySample: "试用示例用品",
      shelfTitle: "你的清洁用品",
      productsOne: "1 件产品",
      productsMany: "{n} 件产品",
      countSelected: "{products}，已选 {n} 件",
      countSaved: "{products}，保存在此设备上",
      hintTap: "点按产品，一起提问。",
      hintSelect: "选择产品，一起提问。",
      storageFull: "此浏览器的存储空间已满，清单可能无法保存。请移除一个产品以腾出空间。",
      askAboutThese: "询问这些产品（{n}）",
      askAboutShelf: "询问你的清洁用品",
      moreFor: "{name} 的更多选项",
      remove: "移除",
      removeName: "移除 {name}",
      cancel: "取消",
      addLede: "两张照片：先拍正面，再拍印有警告和急救说明的背面标签。请放平，光线充足。",
      photoFront: "正面",
      photoFrontHint: "整个瓶子",
      photoBack: "背面标签",
      photoBackHint: "警告和急救说明",
      photoAlt: "{label}照片",
      photoAdded: "已添加{label}",
      retake: "重拍",
      readingLabel: "正在读取标签…",
      aboutSeconds: "约 {n} 秒",
      needsInternetOnce: "每个产品需要联网一次。",
      offlineAdd: "你目前处于离线状态。读取新标签需要联网，但你的清单、提问和急救功能仍可使用。",
      alreadyOnShelf: "已在你的清单中",
      looksLike: "这看起来像你之前添加的“{name}”。",
      replace: "替换",
      keepBoth: "两个都保留",
      tryAgain: "重试",
      readLabel: "读取标签",
      takeBoth: "拍好两张照片后继续。",
      nowFront: "现在拍正面。",
      nowBack: "现在拍背面标签。",
      backToShelf: "返回清单",
      scanOffline: "读取标签需要联网。请在联网后重试。",
      scanPaused: "标签读取暂时暂停。请稍后再试。",
      scanFailed: "无法读取该标签。请把背面标签放平并对准焦点后重试。",
      somethingWrong: "出了点问题。",
    },
  },
  ja: {
    lang: "ja",
    tag: "ja-JP",
    reviewed: false,
    safety: null,
    ui: {
      name: "日本語",
      short: "日",
      askTitle: "棚の製品について質問",
      hint: "下の質問を選ぶか、どの言語でも入力または話してください。",
      placeholder: "製品について質問",
      yourQuestion: "質問",
      ask: "質問する",
      checking: "確認中…",
      suggested: "おすすめの質問",
      pairQuestion: "{a} と {b} を一緒に使ってもいいですか？",
      skinQuestion: "{a} が誰かの皮膚についたらどうすればいいですか？",
      careQuestion: "この棚で気をつけるべきものはありますか？",
      storeQuestion: "一緒に保管してはいけないものはどれですか？",
      itWas: "{name} でした。",
      pairAnd: "{a} と {b}",
      with: "と",
      printed: "表示：{word}",
      showAll: "ラベルの {n} 行をすべて表示",
      showOne: "ラベルのもう一行を表示",
      seeLabelPhoto: "{name} のラベルの写真を見る",
      notOnShelf: "棚にはありません",
      labelCap: "ラベル",
      translatedOnDevice: "この端末で翻訳",
      translatedFromLabel: "ラベルからの翻訳",
      call911: "911 に電話",
      call112: "112 に電話",
      callPoison: "Poison Control（米国）に電話",
      readAloud: "読み上げ",
      stopReading: "読み上げを停止",
      noVoice: "この端末には{language}の音声がありません",
      labelNotRead: "ラベルの文字は読み上げません",
      speak: "質問を話す",
      stopListening: "聞き取りを停止",
      listening: "聞いています…",
      languageChip: "回答の言語：{language}",
      switched: "{language}に切り替えました",
      browserSpeech: "音声入力はブラウザの音声サービスを使います",
      earlier: "前の回答：{label}",
      clear: "クリア",
      askingAbout: "質問の対象",
      answers: "回答",
      deviceDownloadable: "Chrome に内蔵モデルが入ると、この端末でオフラインで回答できます。",
      deviceGet: "端末で回答",
      deviceDownloading: "端末のモデルを取得中",
      deviceReady: "回答はこの端末に残ります。",
      warming: "準備中…（初回のみ）",
      tabShelf: "棚",
      tabAsk: "質問",
      screensNav: "画面",
      samples: "サンプル",
      sampleUs: "米国のサンプル棚",
      sampleNl: "オランダのサンプル棚",
      samplesMissing: "このアプリにはサンプル棚が含まれていません。",
      emptyTitle: "掃除用品の棚は空です",
      emptyLede:
        "各製品を2枚撮影してください：表側と裏のラベルです。ラベルは一度だけ読み取り、その後は印刷された内容をもとに回答します。",
      addProduct: "製品を追加",
      whichSample: "どのサンプル棚にしますか？",
      trySample: "サンプル棚を試す",
      shelfTitle: "掃除用品の棚",
      productsOne: "1 製品",
      productsMany: "{n} 製品",
      countSelected: "{products}、{n} 件選択中",
      countSaved: "{products}、この端末に保存",
      hintTap: "製品をタップして、まとめて質問できます。",
      hintSelect: "製品を選んで、まとめて質問できます。",
      storageFull:
        "このブラウザの保存容量がいっぱいのため、棚が保存されない可能性があります。製品を1つ削除して空きを作ってください。",
      askAboutThese: "これらについて質問（{n}）",
      askAboutShelf: "棚の製品について質問",
      moreFor: "{name} のその他の操作",
      remove: "削除",
      removeName: "{name} を削除",
      cancel: "キャンセル",
      addLede:
        "写真は2枚：表側、次に注意書きと応急処置が書かれた裏のラベル。平らにして、明るい場所で撮影してください。",
      photoFront: "表側",
      photoFrontHint: "ボトル全体",
      photoBack: "裏のラベル",
      photoBackHint: "注意書きと応急処置",
      photoAlt: "{label}の写真",
      photoAdded: "{label}を追加しました",
      retake: "撮り直す",
      readingLabel: "ラベルを読み取り中…",
      aboutSeconds: "約 {n} 秒",
      needsInternetOnce: "製品ごとに一度だけインターネットが必要です。",
      offlineAdd:
        "オフラインです。新しいラベルの読み取りにはインターネットが必要ですが、棚・質問・応急処置は使えます。",
      alreadyOnShelf: "すでに棚にあります",
      looksLike: "以前に追加した「{name}」のようです。",
      replace: "置き換える",
      keepBoth: "両方残す",
      tryAgain: "もう一度試す",
      readLabel: "ラベルを読み取る",
      takeBoth: "2枚とも撮影すると続けられます。",
      nowFront: "次は表側です。",
      nowBack: "次は裏のラベルです。",
      backToShelf: "棚に戻る",
      scanOffline:
        "ラベルの読み取りにはインターネットが必要です。オンラインのときにもう一度お試しください。",
      scanPaused: "ラベルの読み取りは現在一時停止中です。後でもう一度お試しください。",
      scanFailed:
        "ラベルを読み取れませんでした。裏のラベルを平らにし、ピントを合わせてもう一度お試しください。",
      somethingWrong: "問題が発生しました。",
    },
  },
  hi: {
    lang: "hi",
    tag: "hi-IN",
    reviewed: false,
    safety: null,
    ui: {
      name: "हिन्दी",
      short: "हि",
      askTitle: "अपनी शेल्फ़ के बारे में पूछें",
      hint: "नीचे कोई सवाल चुनें, या किसी भी भाषा में अपना सवाल लिखें या बोलें।",
      placeholder: "अपने उत्पादों के बारे में पूछें",
      yourQuestion: "आपका सवाल",
      ask: "पूछें",
      checking: "जाँच हो रही है…",
      suggested: "सुझाए गए सवाल",
      pairQuestion: "क्या मैं {a} और {b} एक साथ इस्तेमाल कर सकता हूँ?",
      skinQuestion: "अगर {a} किसी की त्वचा पर लग जाए तो मैं क्या करूँ?",
      careQuestion: "इस शेल्फ़ पर किस चीज़ से सावधान रहना चाहिए?",
      storeQuestion: "इनमें से किन्हें साथ में नहीं रखना चाहिए?",
      itWas: "वह {name} था।",
      pairAnd: "{a} और {b}",
      with: "और",
      printed: "छपा है: {word}",
      showAll: "लेबल की सभी {n} पंक्तियाँ दिखाएँ",
      showOne: "लेबल की दूसरी पंक्ति दिखाएँ",
      seeLabelPhoto: "{name} के लेबल की फ़ोटो देखें",
      notOnShelf: "आपकी शेल्फ़ पर नहीं",
      labelCap: "लेबल",
      translatedOnDevice: "आपके डिवाइस पर अनुवाद",
      translatedFromLabel: "लेबल से अनुवाद",
      call911: "911 पर कॉल करें",
      call112: "112 पर कॉल करें",
      callPoison: "Poison Control (अमेरिका) को कॉल करें",
      readAloud: "पढ़कर सुनाएँ",
      stopReading: "पढ़ना बंद करें",
      noVoice: "इस डिवाइस पर {language} की आवाज़ नहीं है",
      labelNotRead: "लेबल का पाठ पढ़कर नहीं सुनाया गया",
      speak: "अपना सवाल बोलें",
      stopListening: "सुनना बंद करें",
      listening: "सुन रहा हूँ…",
      languageChip: "जवाब की भाषा: {language}",
      switched: "{language} पर बदला गया",
      browserSpeech: "आवाज़ आपके ब्राउज़र की स्पीच सेवा का उपयोग करती है",
      earlier: "पिछला जवाब: {label}",
      clear: "हटाएँ",
      askingAbout: "इनके बारे में",
      answers: "जवाब",
      deviceDownloadable: "Chrome में बिल्ट-इन मॉडल आने पर जवाब इस डिवाइस पर ऑफ़लाइन काम करते हैं।",
      deviceGet: "डिवाइस पर जवाब पाएँ",
      deviceDownloading: "डिवाइस का मॉडल लाया जा रहा है",
      deviceReady: "जवाब इसी डिवाइस पर रहते हैं।",
      warming: "तैयारी हो रही है… (सिर्फ़ पहली बार)",
      tabShelf: "शेल्फ़",
      tabAsk: "पूछें",
      screensNav: "स्क्रीन",
      samples: "नमूने",
      sampleUs: "अमेरिकी नमूना शेल्फ़",
      sampleNl: "डच नमूना शेल्फ़",
      samplesMissing: "ऐप की इस कॉपी में नमूना शेल्फ़ शामिल नहीं हैं।",
      emptyTitle: "आपकी सफ़ाई की शेल्फ़ खाली है",
      emptyLede:
        "हर उत्पाद की दो फ़ोटो लें: सामने का हिस्सा और पीछे का लेबल। हर लेबल एक बार पढ़ा जाता है, फिर जवाब उस पर छपी बातों से दिए जाते हैं।",
      addProduct: "उत्पाद जोड़ें",
      whichSample: "कौन-सी नमूना शेल्फ़?",
      trySample: "नमूना शेल्फ़ आज़माएँ",
      shelfTitle: "आपकी सफ़ाई की शेल्फ़",
      productsOne: "1 उत्पाद",
      productsMany: "{n} उत्पाद",
      countSelected: "{products}, {n} चुने गए",
      countSaved: "{products}, इस डिवाइस पर सहेजे गए",
      hintTap: "उत्पादों पर टैप करें और उनके बारे में एक साथ पूछें।",
      hintSelect: "उत्पाद चुनें और उनके बारे में एक साथ पूछें।",
      storageFull:
        "इस ब्राउज़र का स्टोरेज भर गया है, इसलिए शेल्फ़ शायद सहेजी न जाए। जगह बनाने के लिए एक उत्पाद हटाएँ।",
      askAboutThese: "इनके बारे में पूछें ({n})",
      askAboutShelf: "अपनी शेल्फ़ के बारे में पूछें",
      moreFor: "{name} के लिए और विकल्प",
      remove: "हटाएँ",
      removeName: "{name} हटाएँ",
      cancel: "रद्द करें",
      addLede:
        "दो फ़ोटो: पहले सामने का हिस्सा, फिर चेतावनियों और प्राथमिक उपचार वाला पीछे का लेबल। इसे सीधा रखें, अच्छी रोशनी में।",
      photoFront: "सामने",
      photoFrontHint: "पूरी बोतल",
      photoBack: "पीछे का लेबल",
      photoBackHint: "चेतावनियाँ और प्राथमिक उपचार",
      photoAlt: "{label} की फ़ोटो",
      photoAdded: "{label} जोड़ा गया",
      retake: "फिर से लें",
      readingLabel: "लेबल पढ़ा जा रहा है…",
      aboutSeconds: "लगभग {n} सेकंड",
      needsInternetOnce: "इसके लिए हर उत्पाद पर एक बार इंटरनेट चाहिए।",
      offlineAdd:
        "आप ऑफ़लाइन हैं। नया लेबल पढ़ने के लिए इंटरनेट चाहिए, लेकिन आपकी शेल्फ़, सवाल और प्राथमिक उपचार काम करते रहेंगे।",
      alreadyOnShelf: "पहले से आपकी शेल्फ़ पर है",
      looksLike: "यह आपके पहले जोड़े गए “{name}” जैसा लगता है।",
      replace: "बदलें",
      keepBoth: "दोनों रखें",
      tryAgain: "फिर कोशिश करें",
      readLabel: "लेबल पढ़ें",
      takeBoth: "आगे बढ़ने के लिए दोनों फ़ोटो लें।",
      nowFront: "अब सामने का हिस्सा।",
      nowBack: "अब पीछे का लेबल।",
      backToShelf: "शेल्फ़ पर वापस",
      scanOffline: "लेबल पढ़ने के लिए इंटरनेट चाहिए। ऑनलाइन होने पर फिर कोशिश करें।",
      scanPaused: "लेबल पढ़ना अभी रुका हुआ है। बाद में फिर कोशिश करें।",
      scanFailed: "वह लेबल पढ़ा नहीं जा सका। पीछे के लेबल को सीधा और साफ़ फ़ोकस में रखकर फिर कोशिश करें।",
      somethingWrong: "कुछ गड़बड़ हो गई।",
    },
  },
};

/** Safety text for a language: its own if reviewed, else English. */
export function safetyStrings(lang: AnswerLang): SafetyStrings {
  return LOCALES[lang].safety ?? EN_SAFETY;
}

export const ENGLISH_SAFETY: SafetyStrings = EN_SAFETY;

/** Fill {placeholders}. */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  // Own keys only: "{constructor}" or "{toString}" must never resolve to a built-in.
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    Object.hasOwn(values, k) ? String(values[k]) : m,
  );
}
