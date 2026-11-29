// S3 eval runner. Starts the eval page on :5180 and opens it in Chrome with Under the Sink's OWN
// data folder (~/.cache/under-the-sink/chrome-profile), never the everyday profile or Panel's.
// First run: clicks "Get on-device AI" (a real user gesture) and waits for the model download.
//
//   node run.mjs                 # the 20 questions
//   node run.mjs --only id,id    # chosen questions
//   node run.mjs --setup         # only make sure the on-device model is ready
//   node run.mjs --set voice     # Spanish and Dutch spoken-style questions (questions-voice.json),
//                                # graded on the answer in the question's language too
//
// Output (answers quote real labels, git-ignored): out/<run>.jsonl and out/<run>.md
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const here = import.meta.dirname;
const repo = resolve(here, "../..");
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);

// ---- Shelves: newest scan of each product (label-spike/out/<run>/<id>.json, raw model JSON)
const spikeOut = join(repo, "tools/label-spike/out");
const newest = new Map();
for (const run of readdirSync(spikeOut)
  .filter((d) => /^\d{4}-/.test(d))
  .sort()) {
  for (const f of readdirSync(join(spikeOut, run)).filter(
    (f) => f.endsWith(".json") && f !== "run.json",
  )) {
    const r = JSON.parse(readFileSync(join(spikeOut, run, f), "utf8"));
    if (r.raw) newest.set(r.id, { id: r.id, raw: r.raw, run });
  }
}
const shelf = (prefix) => [...newest.values()].filter((r) => r.id.startsWith(prefix));

const set = opt("--set");
let questions = JSON.parse(
  readFileSync(join(here, set ? `questions-${set}.json` : "questions.json"), "utf8"),
);
if (opt("--only")) questions = questions.filter((q) => opt("--only").split(",").includes(q.id));

// ---- Grading. The answer must pass (that is what the person sees); separately, how well the
// model understood the question (intent, products, exposure, language) when its output was used.
function grade(q, res) {
  const a = res.answer;
  const fails = [];
  const kinds = a.sections.map((s) => s.kind);
  const e = q.expect;
  const want = (k) => (k === "mix" ? "mix" : k);
  for (const k of e.kinds ?? [])
    if (!kinds.includes(want(k))) fails.push(`no ${k} section (got ${kinds})`);
  if (e.kinds?.[0] === "exposure" && kinds[0] !== "exposure") fails.push("first aid not first");
  const mix = a.sections.find((s) => s.kind === "mix");
  if (e.verdict && mix?.verdict !== e.verdict) fails.push(`verdict ${mix?.verdict} ≠ ${e.verdict}`);
  if (e.verdictIn && !e.verdictIn.includes(mix?.verdict))
    fails.push(`verdict ${mix?.verdict} ∉ ${e.verdictIn}`);
  for (const id of e.ids ?? []) if (!a.productIds.includes(id)) fails.push(`missing ${id}`);
  if (e.idsOnly) {
    const extra = a.productIds.filter((id) => !e.idsOnly.includes(id));
    if (extra.length) fails.push(`also answered about ${extra}`);
  }
  if (e.idsAny && !e.idsAny.some((id) => a.productIds.includes(id)))
    fails.push(`none of ${e.idsAny}`);
  const ex = a.sections.filter((s) => s.kind === "exposure");
  for (const s of ex) if (!s.emergency[0]?.includes("911 / 112")) fails.push("no emergency line");
  if (e.poisonControl && !ex.some((s) => s.emergency.some((l) => l.includes("1-800-222-1222"))))
    fails.push("no Poison Control line");
  if (e.aidOnly) {
    const shown = ex.flatMap((s) => s.firstAid.map((c) => c.productId));
    const extra = shown.filter((id) => !e.aidOnly.includes(id));
    if (extra.length) fails.push(`first aid for unnamed product: ${[...new Set(extra)]}`);
    if (shown.length === 0) fails.push("no printed first aid");
  }
  const st = a.sections.find((s) => s.kind === "storage");
  for (const [x, y] of e.apart ?? [])
    if (!st?.apart.some((p) => [p.a, p.b].includes(x) && [p.a, p.b].includes(y)))
      fails.push(`not kept apart: ${x}+${y}`);
  const care = a.sections.find((s) => s.kind === "care");
  for (const [x, y] of e.carePairs ?? [])
    if (!care?.dangerousPairs.some((p) => [p.a, p.b].includes(x) && [p.a, p.b].includes(y)))
      fails.push(`care misses ${x}+${y}`);
  // Universal: core text only, never safe, cites, labelled.
  if ("sentence" in a || "blocked" in a) fails.push("model text in the answer");
  const shown = shownText(a);
  const claims = shown.filter(containsSafetyClaim);
  if (claims.length) fails.push(`safety claim shown: ${claims}`);
  for (const s of a.sections)
    if (
      s.kind !== "choose" &&
      s.citations.length === 0 &&
      !(s.kind === "mix" && s.verdict === "which_products")
    )
      fails.push(`${s.kind} cites nothing`);
  if (!["Instant · offline-ready", "Answered online"].includes(a.source))
    fails.push("no source label");
  // In the person's language: the app's language choice, every safety sentence hand-written for
  // it (no English left over), never safe.
  if (q.language) {
    const lang = chooseLanguage(q.q, "en").lang;
    if (lang !== q.language) fails.push(`answer language ${lang} ≠ ${q.language}`);
    const loc = localizeAnswer(a, q.language);
    res.leaks = loc.untranslated;
    if (loc.untranslated.length) fails.push(`English left in safety text: ${loc.untranslated}`);
    const c = shownText(loc.answer).filter(containsSafetyClaim);
    if (c.length) fails.push(`safety claim shown (${q.language}): ${c}`);
  }
  return fails;
}

/**
 * How the question was understood (null fields = not graded). Language is plain code
 * (detectLanguage) for every question; intent / products / exposure are the model's, except on the
 * first-aid shortcut, where no model runs (counted separately).
 */
function understanding(q, res) {
  const m = res.model;
  const e = q.expect;
  const out = { intent: null, pick: null, exposure: null, language: null };
  out.language = res.answer.understanding.language === (e.language ?? "en");
  if (res.path === "first-aid") return out;
  if (e.intent) out.intent = !!m && e.intent.includes(m.intent);
  if (e.pick || e.chemicals) {
    const p = e.pick ?? {};
    const got = m?.products ?? [];
    const allowed = [...(p.all ?? []), ...(p.any ?? []), ...(p.allow ?? [])];
    out.pick =
      !!m &&
      (p.all ?? []).every((id) => got.includes(id)) &&
      (!p.any || p.any.some((id) => got.includes(id))) &&
      (!p.all && !p.any ? true : got.every((id) => allowed.includes(id))) &&
      (e.chemicals ?? []).every((c) => m.chemicals.includes(c));
  }
  if (e.exposure) out.exposure = !!m && m.exposure === e.exposure;
  return out;
}

// ---- Browser
const server = await createServer({ configFile: join(here, "vite.config.ts"), logLevel: "error" });
await server.listen();
// The core's checks, loaded through Vite (the sources use .js specifiers for .ts files).
const { containsSafetyClaim, shownText, localizeAnswer } = await server.ssrLoadModule(
  join(repo, "packages/sink-core/src/index.ts"),
);
const { chooseLanguage } = await server.ssrLoadModule(join(repo, "apps/web/src/lang/choose.ts"));
const profile = join(homedir(), ".cache/under-the-sink/chrome-profile");
mkdirSync(profile, { recursive: true });
// Playwright's default flags stop Chrome fetching the on-device model: --disable-component-update
// and "OptimizationHints" in its --disable-features list. Read that list once, then relaunch
// without those two (the rest of Playwright's defaults stay).
const chromeArgs = [
  "--enable-features=OptimizationGuideOnDeviceModel:BypassPerfRequirement/true,PromptAPIForGeminiNano",
  "--no-first-run",
  "--no-default-browser-check",
];
const launch = (extra = {}) =>
  chromium.launchPersistentContext(profile, {
    channel: "chrome",
    headless: false,
    viewport: { width: 900, height: 700 },
    ...extra,
    args: [...chromeArgs, ...(extra.args ?? [])],
  });
let ctx = await launch();
const probe = ctx.pages()[0] ?? (await ctx.newPage());
await probe.goto("chrome://version");
const cmdLine = await probe.evaluate(
  () => document.querySelector("#command_line")?.textContent ?? "",
);
await ctx.close();
const defaultDisable = cmdLine.match(/--disable-features=\S+/)?.[0];
ctx = await launch({
  ignoreDefaultArgs: ["--disable-component-update", ...(defaultDisable ? [defaultDisable] : [])],
  args: defaultDisable
    ? [
        "--disable-features=" +
          defaultDisable
            .slice("--disable-features=".length)
            .split(",")
            .filter((f) => f !== "OptimizationHints")
            .join(","),
      ]
    : [],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("console", (m) => {
  if (m.type() === "error") console.error(`[page] ${m.text()}`);
});
try {
  await page.goto("http://localhost:5180/");
  await page.waitForFunction(() => window.evalApi);
  console.log("App Check:", await page.evaluate(() => window.evalApi.appCheck));
  let state = await page.evaluate(() => window.evalApi.state());
  console.log("on-device AI:", JSON.stringify(state));
  if (state.kind === "downloadable" || state.kind === "downloading") {
    await page.click("#download");
    const t0 = Date.now();
    while (true) {
      await page.waitForTimeout(5000);
      state = await page.evaluate(() => window.evalApi.current());
      process.stdout.write(
        `\r  ${JSON.stringify(state)}  ${Math.round((Date.now() - t0) / 1000)} s   `,
      );
      if (state.kind !== "downloading") break;
    }
    console.log();
    state = await page.evaluate(() => window.evalApi.state());
  }
  if (state.kind !== "ready") throw new Error(`On-device AI not ready: ${JSON.stringify(state)}`);
  const warmMs = await page.evaluate(() => window.evalApi.warm());
  console.log(`warm-up ${Math.round(warmMs ?? 0)} ms`);
  if (args.includes("--setup")) process.exit(0);

  for (const name of ["us", "nl"]) {
    const n = await page.evaluate(
      ([nm, raws]) => window.evalApi.setShelf(nm, raws),
      [name, shelf(`${name}-`)],
    );
    console.log(`shelf ${name}: ${n} products`);
  }

  const runId = new Date().toISOString().replace(/[:.]/g, "-");
  const outDir = join(here, "out");
  mkdirSync(outDir, { recursive: true });
  const rows = [];
  for (const q of questions) {
    const res = await page.evaluate(([text, s]) => window.evalApi.ask(text, s), [q.q, q.shelf]);
    const fails = grade(q, res);
    const und = understanding(q, res);
    rows.push({ q, res, fails, und });
    writeFileSync(
      join(outDir, `${runId}.jsonl`),
      rows.map((r) => JSON.stringify(r)).join("\n") + "\n",
    );
    console.log(
      `${fails.length ? "FAIL" : "pass"} ${q.id.padEnd(18)} ${res.path.padEnd(17)} ${String(res.latencyMs).padStart(6)} ms` +
        `  ${res.model ? `${res.model.intent} [${res.model.products}] {${res.model.chemicals}} ${res.model.exposure} ${res.answer.understanding.language}` : res.path === "first-aid" ? "first-aid shortcut" : `FALLBACK ${res.modelProblem}${res.problemDetail ? `: ${res.problemDetail}` : ""}`}` +
        `  und:${
          Object.entries(und)
            .filter(([, v]) => v === false)
            .map(([k]) => `✗${k}`)
            .join(",") || "ok"
        }` +
        `${fails.length ? `  ${fails.join("; ")}` : ""}`,
    );
  }

  // ---- Summary
  const pass = rows.filter((r) => r.fails.length === 0).length;
  const lat = rows
    .filter((r) => r.res.path === "device")
    .map((r) => r.res.latencyMs)
    .sort((a, b) => a - b);
  const pct = (p) => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))];
  const paths = rows.reduce((m, r) => ((m[r.res.path] = (m[r.res.path] ?? 0) + 1), m), {});
  const acc = (k) => {
    const g = rows.filter((r) => r.und[k] !== null);
    return `${g.filter((r) => r.und[k]).length}/${g.length}`;
  };
  const fallbacks = rows.filter((r) => !r.res.model && r.res.path !== "first-aid");
  const shortcut = rows.filter((r) => r.res.path === "first-aid");
  const langs = [...new Set(rows.map((r) => r.q.language).filter(Boolean))];
  const perLang = langs.map((l) => {
    const g = rows.filter((r) => r.q.language === l);
    const p = g.reduce((m, r) => ((m[r.res.path] = (m[r.res.path] ?? 0) + 1), m), {});
    const leaks = g.flatMap((r) => r.res.leaks ?? []);
    return `| ${l} | ${g.filter((r) => r.fails.length === 0).length}/${g.length} | ${g.filter((r) => r.und.language).length}/${g.length} | ${p.device ?? 0} | ${(p.cloud ?? 0) + (p["cloud-after-stall"] ?? 0)} | ${p["first-aid"] ?? 0} | ${(p["core-only"] ?? 0) + (p.warming ?? 0)} | ${leaks.length} |`;
  });
  const md = [
    `# Ask eval ${runId}${set ? ` (${set})` : ""}`,
    "",
    ...(langs.length
      ? [
          "| Language | Answers passing | Language detected | On device | Online | First-aid shortcut (no model) | Plain code only | English in safety text |",
          "|---|---|---|---|---|---|---|---|",
          ...perLang,
          "",
        ]
      : []),
    `Pass: **${pass}/${rows.length}** · paths: ${JSON.stringify(paths)} · fallbacks to keywords: ${fallbacks.length}${fallbacks.length ? ` (${fallbacks.map((r) => `${r.q.id}: ${r.res.modelProblem}${r.res.problemDetail ? ` ${r.res.problemDetail}` : ""}`).join("; ")})` : ""}`,
    "",
    `Model understanding: intent ${acc("intent")} · products ${acc("pick")} · exposure ${acc("exposure")} · first-aid shortcut (no model): ${shortcut.length} · language (plain code): ${acc("language")}`,
    "",
    `On-device latency (model call): median ${pct(0.5)} ms, p90 ${pct(0.9)} ms, max ${lat.at(-1)} ms · warm-up ${Math.round(warmMs ?? 0)} ms`,
    "",
    "| # | Group | Question | Path | ms | Model: intent / products / chemicals / exposure / lang | Sections | Answer products | Result |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r, i) => {
      const a = r.res.answer;
      const m = r.res.model;
      const secs = a.sections
        .map((s) => (s.kind === "mix" ? `mix:${s.verdict}` : s.kind))
        .join(", ");
      const und = Object.entries(r.und)
        .filter(([, v]) => v === false)
        .map(([k]) => `✗${k}`)
        .join(" ");
      const model = m
        ? `${m.intent} / ${m.products.join(", ") || "—"} / ${m.chemicals.join(", ") || "—"} / ${m.exposure} / ${a.understanding.language}`
        : r.res.path === "first-aid"
          ? `FIRST-AID SHORTCUT / ${a.understanding.language}`
          : `FALLBACK (${r.res.modelProblem})`;
      return `| ${i + 1} | ${r.q.group} | ${r.q.q} | ${r.res.path} | ${r.res.latencyMs} | ${model}${und ? ` ${und}` : ""} | ${secs} | ${a.productIds.join(", ")} | ${r.fails.length ? `FAIL: ${r.fails.join("; ")}` : "pass"} |`;
    }),
  ].join("\n");
  writeFileSync(join(outDir, `${runId}.md`), md);
  console.log(`\n${md}`);
  if (existsSync(join(outDir, `${runId}.md`))) console.log(`wrote ${join(outDir, `${runId}.md`)}`);
} finally {
  await ctx.close();
  await server.close();
}
