/**
 * Every fixed sentence the app shows about safety. Plain words, no jargon. Nothing here (or
 * anywhere) may say a combination is safe; test/neverSafe.test.ts scans every answer.
 */
export const WORDS = {
  dontUseTogether: "Don't use these together",
  dontMix: "Don't mix them",
  cantConfirm: (name: string) => `I can't confirm what's in ${name}.`,
  labelSaysDontMix: (name: string) => `The ${name} label says not to mix it with other products.`,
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
} as const;
