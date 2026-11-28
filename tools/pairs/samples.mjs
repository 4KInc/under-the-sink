// Writes the "Try a sample shelf" data: the newest scan (raw label JSON) of six products, US and NL,
// to apps/web/public/samples/shelf.json. Real label text, so the file is git-ignored.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "./records.mjs";

const IDS = [
  "us-bleach",
  "us-toilet-gel",
  "us-glass",
  "nl-bleach-gel",
  "nl-descaler",
  "nl-dish-yellow",
];
const out = join(repo, "tools/label-spike/out");
const newest = new Map();
for (const run of readdirSync(out)
  .filter((d) => /^\d{4}-/.test(d))
  .sort())
  for (const id of IDS) {
    try {
      const r = JSON.parse(readFileSync(join(out, run, `${id}.json`), "utf8"));
      if (r.raw) newest.set(id, r.raw);
    } catch {
      /* not in this run */
    }
  }
const dir = join(repo, "apps/web/public/samples");
mkdirSync(dir, { recursive: true });
writeFileSync(
  join(dir, "shelf.json"),
  JSON.stringify(IDS.filter((id) => newest.has(id)).map((id) => ({ id, raw: newest.get(id) }))),
);
console.log(`wrote ${IDS.filter((id) => newest.has(id)).length} sample products`);
