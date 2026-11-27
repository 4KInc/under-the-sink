// Turns the newest (or a given) run into out/<run>/report.md: one row per product with hazard
// classes, signal word / pictograms, printed mixing warnings (original + English) and confidence.
// The report quotes label text, so it stays in out/ (git-ignored).
//   node report.mjs [runId]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(import.meta.dirname, "out");
const runId =
  process.argv[2] ??
  readdirSync(out, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .at(-1);
const run = JSON.parse(readFileSync(join(out, runId, "run.json"), "utf8"));

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
const pct = (c) => `${Math.round(c * 100)}%`;
const rows = [
  "| Product | Hazard class (conf) | Evidence | Signal word / pictograms | Printed mixing warnings: original → English (conf) | First aid lines | Lowest field | Unreadable | Latency |",
  "|---|---|---|---|---|---|---|---|---|",
];
const lat = [];
for (const r of run.results) {
  if (!r.record) {
    rows.push(`| ${r.id} | **ERROR** ${cell(r.error)} | | | | | | | |`);
    continue;
  }
  const x = r.record;
  lat.push(r.latencyMs);
  const conf = Object.entries(r.raw?.confidence ?? {}).sort((a, b) => a[1] - b[1])[0];
  const warn = x.mixingWarnings.value.length
    ? x.mixingWarnings.value
        .map((w) =>
          w.language.startsWith("en") ? `"${w.original}"` : `"${w.original}" → ${w.english}`,
        )
        .join("<br>")
    : "_none printed_";
  const marks = [x.signalWord.value ?? "—", x.pictograms.value.join(" ") || "—"].join(" / ");
  rows.push(
    `| ${cell(x.name)} \`${r.id}\` | ${x.hazardClasses.value.join(", ")} (${pct(x.hazardClasses.confidence)}) | ${cell(x.hazardEvidence)} | ${marks} | ${cell(warn)} (${pct(x.mixingWarnings.confidence)}) | ${x.firstAid.value.length} | ${conf ? `${conf[0]} ${pct(conf[1] > 1 ? conf[1] / 100 : conf[1])}` : ""} | ${cell(x.unreadable)} | ${(r.latencyMs / 1000).toFixed(1)} s |`,
  );
}
lat.sort((a, b) => a - b);
const md = `# Label spike ${runId}

Model: ${run.query.model ?? "gemini-3.8-flash"} · products: ${run.results.length} · errors: ${run.results.filter((r) => !r.record).length} · latency median ${(lat[Math.floor(lat.length / 2)] / 1000).toFixed(1)} s, max ${(lat.at(-1) / 1000).toFixed(1)} s

${rows.join("\n")}
`;
writeFileSync(join(out, runId, "report.md"), md);
console.log(md);
