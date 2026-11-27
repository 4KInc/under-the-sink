// Newest scan of each product from tools/label-spike/out (raw model JSON), re-read with today's
// fromRawLabel. Shared by check.mjs and the S5 matrix run. Local data only (git-ignored).
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "vite";

export const repo = resolve(import.meta.dirname, "../..");

export async function loadCore() {
  const server = await createServer({
    configFile: false,
    root: repo,
    logLevel: "error",
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  const core = await server.ssrLoadModule(join(repo, "packages/sink-core/src/index.ts"));
  return { core, close: () => server.close() };
}

export function newestRecords(core) {
  const out = join(repo, "tools/label-spike/out");
  const newest = new Map();
  for (const run of readdirSync(out)
    .filter((d) => /^\d{4}-/.test(d))
    .sort()) {
    for (const f of readdirSync(join(out, run)).filter(
      (f) => f.endsWith(".json") && f !== "run.json",
    )) {
      const r = JSON.parse(readFileSync(join(out, run, f), "utf8"));
      if (r.raw) newest.set(r.id, { record: core.fromRawLabel(r.raw, r.id), run });
    }
  }
  return newest;
}
