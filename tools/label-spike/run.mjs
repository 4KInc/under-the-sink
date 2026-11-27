// S1 scan runner. Starts the spike page on :5180, opens it in headless Chrome with a throwaway
// profile (never the everyday profile), and scans products from photos/manifest.json one at a time.
//
//   node run.mjs                 # the S1 sample (manifest "s1": true)
//   node run.mjs --all           # every product
//   node run.mjs --only a,b      # chosen ids
//   node run.mjs --smoke         # the first sample product only
//   --model gemini-x --edge 2560 # cloud model and photo long edge
//
// Output (transcribed from real labels, git-ignored): out/<run>/<id>.json and out/<run>/run.json.
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const here = import.meta.dirname;
const repo = resolve(here, "../..");
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const manifest = JSON.parse(readFileSync(join(repo, "photos/manifest.json"), "utf8"));
let products = manifest.filter((p) => p.s1);
if (args.includes("--all")) products = manifest;
if (opt("--only")) {
  const ids = opt("--only").split(",");
  products = manifest.filter((p) => ids.includes(p.id));
}
if (args.includes("--smoke")) products = products.slice(0, 1);

const photosRoot = join(repo, "photos");
const query = new URLSearchParams();
if (opt("--model")) query.set("model", opt("--model"));
if (opt("--edge")) query.set("edge", opt("--edge"));

const runId = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = join(here, "out", runId);
mkdirSync(outDir, { recursive: true });

const server = await createServer({ configFile: join(here, "vite.config.ts"), logLevel: "error" });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), "sink-chrome-"));
const ctx = await chromium.launchPersistentContext(profile, { channel: "chrome", headless: true });
const results = [];
try {
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") console.error(`[page] ${m.text()}`);
  });
  await page.goto(`http://localhost:5180/?${query}`);
  const ready = await page.evaluate(() => window.spike.ready);
  console.log("ready", ready);
  if (ready.appCheck !== "debug")
    throw new Error("No App Check debug token in apps/web/.env.local");

  for (const p of products) {
    // Vite's /@fs needs the real path behind the photos/ symlinks.
    const photos = [...p.front, ...p.back].map((f) => realpathSync(join(photosRoot, f)));
    const product = { id: p.id, name: p.name, photos };
    process.stdout.write(`${p.id} (${photos.length} photos)… `);
    const r = await page.evaluate((prod) => window.spike.scan(prod), product);
    results.push({ ...r, name: p.name, photos: photos.length });
    writeFileSync(join(outDir, `${p.id}.json`), JSON.stringify(r, null, 2));
    console.log(r.error ? `ERROR ${r.error}` : `${r.latencyMs} ms, ${r.inferenceSource}`);
  }
} finally {
  writeFileSync(
    join(outDir, "run.json"),
    JSON.stringify({ runId, query: Object.fromEntries(query), results }, null, 2),
  );
  await ctx.close();
  await server.close();
  rmSync(profile, { recursive: true, force: true });
}
console.log(`wrote ${outDir}`);
