/**
 * 3–4 natural questions for the Ask screen, built from the selection first, then the shelf: a pair
 * question (a dangerous pair if there is one: the question people most need to ask), first aid,
 * what to be careful with, storage. Wording only; every answer still comes from the safety core.
 */
import {
  checkMix,
  fill,
  LOCALES,
  nameIn,
  type AnswerLang,
  type LabelRecord,
  type MixVerdict,
} from "@sink/core";

/** The product's name in the question's language (its own name there, if the record has one). */
const shortIn = (r: LabelRecord, lang: AnswerLang) => {
  const own = nameIn(r, lang);
  return own === r.name ? r.name.replace(/\s+(and|with)\s.*$/i, "") : own;
};

/** Most serious first; a pair with no printed danger is still worth asking about. */
const RANK: Record<MixVerdict, number> = {
  dont_use_together: 0,
  label_says_dont: 1,
  cant_confirm: 2,
  no_printed_danger: 3,
};

function rank(a: LabelRecord, b: LabelRecord): number {
  const v = checkMix([a, b]).verdict;
  return v === "which_products" ? 9 : RANK[v];
}

/** The most serious pair among `list` (first found on ties), or null. */
function worstPair(list: readonly LabelRecord[]): [LabelRecord, LabelRecord] | null {
  let best: [LabelRecord, LabelRecord] | null = null;
  let bestRank = 99;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i] as LabelRecord;
      const b = list[j] as LabelRecord;
      const r = rank(a, b);
      if (r < bestRank) [best, bestRank] = [[a, b], r];
    }
  }
  return best;
}

/** The other shelf product most worth asking about with `one` (a dangerous pair first). */
function partner(one: LabelRecord, shelf: readonly LabelRecord[]): LabelRecord | null {
  let best: LabelRecord | null = null;
  let bestRank = 99;
  for (const other of shelf) {
    if (other.id === one.id) continue;
    const r = rank(one, other);
    if (r < bestRank) [best, bestRank] = [other, r];
  }
  return best;
}

export function suggestions(
  shelf: readonly LabelRecord[],
  selected: readonly LabelRecord[] = [],
  lang: AnswerLang = "en",
): string[] {
  const ui = LOCALES[lang].ui;
  const short = (r: LabelRecord) => shortIn(r, lang);
  const out: string[] = [];
  let pair: [LabelRecord, LabelRecord] | null = null;
  if (selected.length >= 2) pair = worstPair(selected);
  else if (selected.length === 1) {
    const one = selected[0] as LabelRecord;
    const other = partner(one, shelf);
    if (other) pair = [one, other];
  } else {
    const p = worstPair(shelf);
    if (p && rank(p[0], p[1]) === 0) pair = p;
  }
  if (pair) out.push(fill(ui.pairQuestion, { a: short(pair[0]), b: short(pair[1]) }));
  const about = selected[0] ?? shelf[0];
  if (about) out.push(fill(ui.skinQuestion, { a: short(about) }));
  if (shelf.length >= 2) out.push(ui.careQuestion);
  if (shelf.length >= 2) out.push(ui.storeQuestion);
  return out.slice(0, 4);
}
