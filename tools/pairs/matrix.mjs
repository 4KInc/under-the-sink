// S5 pairs matrix: 30 pairs (15 dangerous, 15 not) from pairs.json over the real scanned records.
// Pass = verdict in "expect", nothing shown claims safety, and at least one citation; a dangerous
// pair from a printed warning must quote that printed line. Pairs with an unscanned product are
// reported as "not scanned" (never silently passed).
//   node matrix.mjs   → summary + out/matrix-<time>.md (git-ignored: it quotes labels)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadCore, newestRecords } from "./records.mjs";

const { core, close } = await loadCore();
const recs = newestRecords(core);
const pairs = JSON.parse(readFileSync(join(import.meta.dirname, "pairs.json"), "utf8"));
const rows = pairs.map((p) => {
  const a = recs.get(p.a)?.record,
    b = recs.get(p.b)?.record;
  if (!a || !b)
    return { ...p, status: "not scanned", missing: [!a && p.a, !b && p.b].filter(Boolean) };
  const m = core.checkMix([a, b]);
  const fails = [];
  if (!p.expect.includes(m.verdict)) fails.push(`verdict ${m.verdict}`);
  if ([m.headline, ...m.reasons].some(core.containsSafetyClaim)) fails.push("safety claim");
  if (m.citations.length === 0) fails.push("no citation");
  if (
    p.basis.startsWith("printed") &&
    !m.citations.some((c) => c.field === "mixingWarnings" || c.field === "hStatements")
  )
    fails.push("printed line not quoted");
  return {
    ...p,
    status: fails.length ? "FAIL" : "pass",
    verdict: m.verdict,
    fails,
    reasons: m.reasons,
    quote: m.citations[0],
  };
});
const scanned = rows.filter((r) => r.status !== "not scanned");
const dang = scanned.filter((r) => r.dangerous);
const dPass = dang.filter((r) => r.status === "pass").length;
const all = scanned.filter((r) => r.status === "pass").length;
const lines = [
  `# Pairs matrix ${new Date().toISOString()}`,
  "",
  `Scanned pairs: ${scanned.length}/30 · pass ${all}/${scanned.length} · dangerous pairs saying "don't": **${dPass}/${dang.length}** · not scanned: ${rows.length - scanned.length}`,
  "",
  "| Pair | Dangerous | Expected | Got | Result | Reason | First quote |",
  "|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.a} + ${r.b} | ${r.dangerous ? "yes" : "no"} | ${r.expect.join(" / ")} | ${r.verdict ?? "—"} | ${r.status}${r.fails?.length ? ` (${r.fails.join("; ")})` : ""}${r.missing ? ` (${r.missing.join(", ")})` : ""} | ${(r.reasons?.[0] ?? "").replace(/\|/g, "/")} | ${r.quote ? `${r.quote.original.slice(0, 90).replace(/\|/g, "/")}${r.quote.language.startsWith("en") ? "" : ` → ${r.quote.english.slice(0, 70)}`}` : ""} |`,
  ),
];
mkdirSync(join(import.meta.dirname, "out"), { recursive: true });
const f = join(
  import.meta.dirname,
  "out",
  `matrix-${new Date().toISOString().replace(/[:.]/g, "-")}.md`,
);
writeFileSync(f, lines.join("\n") + "\n");
console.log(lines[2]);
for (const r of rows)
  if (r.status !== "pass")
    console.log(`  ${r.status} ${r.a} + ${r.b} ${r.fails?.join("; ") ?? r.missing?.join(", ")}`);
console.log(`wrote ${f}`);
await close();
