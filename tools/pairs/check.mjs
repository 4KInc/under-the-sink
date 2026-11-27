// Runs the safety core over every pair of real scanned records (and storage / first aid), then
// checks: the known dangerous pairs say "don't", nothing shown claims safety, every answer cites.
// Prints a summary; full detail goes to out/check-<time>.json (git-ignored: it quotes labels).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCore, newestRecords } from "./records.mjs";

const { core, close } = await loadCore();
const recs = [...newestRecords(core).values()].map((x) => x.record);
const byId = new Map(recs.map((r) => [r.id, r]));

// Pairs that must be "don't use together" on a real shelf (same country), from the labels as read
// by eye in S1: class rules and printed warnings naming the other product's type.
const MUST_DONT = [
  ["us-bleach", "us-toilet-gel"],
  ["us-bleach", "us-glass"],
  ["us-cleaner-bleach", "us-glass"],
  ["us-cleaner-bleach", "us-toilet-gel"],
  ["nl-bleach-gel", "nl-descaler"],
  ["nl-bleach-gel", "nl-disinfectant-blue"],
  ["nl-bleach-gel", "nl-dishwasher-pods"],
  ["nl-descaler", "nl-dishwasher-pods"],
  ["nl-disinfectant-blue", "nl-dishwasher-pods"],
];
const key = (a, b) => [a, b].sort().join(" + ");
const must = new Set(MUST_DONT.map(([a, b]) => key(a, b)));

const rows = [];
const problems = [];
for (let i = 0; i < recs.length; i++) {
  for (let j = i + 1; j < recs.length; j++) {
    const a = recs[i],
      b = recs[j];
    const m = core.checkMix([a, b]);
    const sameShelf = a.id.slice(0, 3) === b.id.slice(0, 3);
    rows.push({
      pair: key(a.id, b.id),
      sameShelf,
      verdict: m.verdict,
      rules: m.pairs[0].rules,
      reasons: m.reasons,
      cites: m.citations.length,
    });
    const texts = [m.headline, ...m.reasons];
    if (texts.some(core.containsSafetyClaim)) problems.push(`${key(a.id, b.id)}: safety claim`);
    if (m.citations.length === 0) problems.push(`${key(a.id, b.id)}: no citation`);
  }
}
for (const p of must) {
  const r = rows.find((x) => x.pair === p);
  if (r?.verdict !== "dont_use_together") problems.push(`MISS ${p}: ${r?.verdict}`);
}
const extraDont = rows.filter(
  (r) => r.sameShelf && r.verdict === "dont_use_together" && !must.has(r.pair),
);

// Storage and first aid over each shelf.
for (const prefix of ["us-", "nl-"]) {
  const shelf = recs.filter((r) => r.id.startsWith(prefix));
  const st = core.storageAnswer(shelf);
  if (
    [st.headline, ...st.notes, ...st.apart.flatMap((p) => p.reasons)].some(core.containsSafetyClaim)
  )
    problems.push(`${prefix} storage: safety claim`);
  for (const r of shelf) {
    const e = core.exposureAnswer(r, "my kid touched it");
    if (!e.emergency[0]?.includes("911 / 112")) problems.push(`${r.id}: no emergency line`);
    if (r.region === "US" && !e.emergency.includes(core.WORDS.poisonControlUS))
      problems.push(`${r.id}: no Poison Control`);
  }
}

const count = (f) =>
  rows.filter(f).reduce((m, r) => ((m[r.verdict] = (m[r.verdict] ?? 0) + 1), m), {});
console.log(
  `records: ${recs.length} · pairs: ${rows.length} (same shelf ${rows.filter((r) => r.sameShelf).length})`,
);
console.log(
  "same-shelf verdicts:",
  count((r) => r.sameShelf),
);
console.log(
  "all verdicts:",
  count(() => true),
);
console.log(
  `must-don't pairs: ${MUST_DONT.length}, misses: ${problems.filter((p) => p.startsWith("MISS")).length}`,
);
console.log("extra same-shelf don'ts (not in the must list):");
for (const r of extraDont)
  console.log(`  ${r.pair}  rules=${r.rules.join(",") || "-"}  ${r.reasons[0]}`);
console.log(
  "same-shelf can't-confirm:",
  rows.filter((r) => r.sameShelf && r.verdict === "cant_confirm").map((r) => r.pair),
);
console.log(
  "degreaser classes:",
  byId.get("us-degreaser")?.hazardClasses.value,
  "descaler signal:",
  byId.get("nl-descaler")?.signalWord,
);
console.log(`problems: ${problems.length}`);
for (const p of problems) console.log(`  ${p}`);
mkdirSync(join(import.meta.dirname, "out"), { recursive: true });
const f = join(
  import.meta.dirname,
  "out",
  `check-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
);
writeFileSync(f, JSON.stringify(rows, null, 1));
console.log(`wrote ${f}`);
await close();
