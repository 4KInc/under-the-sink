// The evidence rule's effect on real records: every pair of the newest scans, once with the
// classes as the reader claimed them (before the rule) and once as the rule leaves them. Prints each
// class the rule drops and every pair verdict that changes. Local data only (git-ignored outputs).
//
//   node tools/pairs/evidence-diff.mjs [--all-runs]   # --all-runs: every scan, not just the newest
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadCore, repo } from "./records.mjs";

const { core, close } = await loadCore();
const out = join(repo, "tools/label-spike/out");
const allRuns = process.argv.includes("--all-runs");
const scans = [];
const newest = new Map();
for (const run of readdirSync(out)
  .filter((d) => /^\d{4}-/.test(d))
  .sort())
  for (const f of readdirSync(join(out, run)).filter(
    (f) => f.endsWith(".json") && f !== "run.json",
  )) {
    const r = JSON.parse(readFileSync(join(out, run, f), "utf8"));
    if (!r.raw) continue;
    const s = { id: r.id, run, raw: r.raw };
    scans.push(s);
    newest.set(r.id, s);
  }
const set = allRuns ? scans : [...newest.values()];

// "Before": the same record with the classes exactly as the reader claimed them.
function before(raw, id) {
  const rec = core.fromRawLabel(raw, id);
  let cls = [...new Set((raw.hazardClasses ?? []).filter((h) => core.HAZARD_CLASSES.includes(h)))];
  if (cls.length === 0) cls = ["unknown"];
  const c = raw.confidence?.hazardClasses;
  const conf =
    cls.length === 1 && cls[0] === "unknown"
      ? 0
      : typeof c === "number"
        ? c > 1
          ? c / 100
          : c
        : 0;
  return { ...rec, hazardClasses: { value: cls, confidence: conf } };
}

let dropped = 0;
console.log("Classes dropped (no printed evidence):");
for (const s of set) {
  const r = core.fromRawLabel(s.raw, s.id);
  if (r.hazardDropped.length) {
    dropped++;
    console.log(
      `  ${s.id} (${s.run.slice(0, 16)}): dropped ${r.hazardDropped.join(", ")}; now ${r.hazardClasses.value.join(", ")}`,
    );
  }
}
console.log(`  ${dropped} of ${set.length} records changed`);

if (!allRuns) {
  const ids = [...newest.keys()].sort();
  const B = new Map(ids.map((id) => [id, before(newest.get(id).raw, id)]));
  const A = new Map(ids.map((id) => [id, core.fromRawLabel(newest.get(id).raw, id)]));
  const counts = { before: {}, after: {} };
  const changes = [];
  let away = 0;
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const [a, b] = [ids[i], ids[j]];
      const vb = core.checkMix([B.get(a), B.get(b)]).verdict;
      const va = core.checkMix([A.get(a), A.get(b)]).verdict;
      counts.before[vb] = (counts.before[vb] ?? 0) + 1;
      counts.after[va] = (counts.after[va] ?? 0) + 1;
      if (va !== vb) {
        // Away from "don't": to "no printed danger", or from "don't use together" to anything
        // but itself and "can't confirm" (which still says don't mix).
        const isAway =
          va === "no_printed_danger" || (vb === "dont_use_together" && va === "label_says_dont");
        if (isAway) away++;
        changes.push(`  ${isAway ? "AWAY " : "     "}${a} + ${b}: ${vb} → ${va}`);
      }
    }
  console.log(`\nPairs: ${(ids.length * (ids.length - 1)) / 2}`);
  console.log("Before:", JSON.stringify(counts.before));
  console.log("After: ", JSON.stringify(counts.after));
  console.log(`Changed verdicts: ${changes.length} (moving away from "don't": ${away})`);
  for (const c of changes) console.log(c);
}
await close();
