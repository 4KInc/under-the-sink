// Writes the two sample shelves ("US sample shelf", "Dutch sample shelf") to apps/web/public/samples/:
// shelves.json (the newest scan of each product, raw label JSON) plus downsized real photos (front
// for the shelf card, back labels for the proof next to each quoted line). Real label text and
// photos, so everything here is git-ignored.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { repo } from "./records.mjs";

const SHELVES = [
  {
    id: "us",
    name: "US sample shelf",
    ids: ["us-bleach", "us-toilet-gel", "us-glass", "us-dish-blue", "us-apc-lemon"],
  },
  {
    id: "nl",
    name: "Dutch sample shelf",
    ids: [
      "nl-bleach-gel",
      "nl-descaler",
      "nl-dish-yellow",
      "nl-handsoap-refill",
      "nl-disinfectant-clear",
    ],
  },
];
// Generic names in other languages, hand-written (no brands). The answer shows a product by its name
// in the answer language when it has one (display only; never used for safety).
const NAMES = {
  "us-bleach": { es: "lejía con cloro", nl: "chloorbleek", fr: "eau de Javel", de: "Chlorbleiche" },
  "us-toilet-gel": {
    es: "limpiador de inodoros",
    nl: "toiletreiniger",
    fr: "nettoyant WC",
    de: "WC-Reiniger",
  },
  "us-glass": {
    es: "limpiacristales",
    nl: "glasreiniger",
    fr: "nettoyant vitres",
    de: "Glasreiniger",
  },
  "us-dish-blue": {
    es: "lavavajillas líquido",
    nl: "afwasmiddel",
    fr: "liquide vaisselle",
    de: "Spülmittel",
  },
  "us-apc-lemon": {
    es: "limpiador multiusos",
    nl: "allesreiniger",
    fr: "nettoyant multi-usages",
    de: "Allzweckreiniger",
  },
  "nl-bleach-gel": {
    es: "gel de inodoro con lejía",
    nl: "wc-gel met bleek",
    fr: "gel WC à la Javel",
    de: "WC-Gel mit Chlorbleiche",
  },
  "nl-descaler": {
    es: "desincrustante para inodoros",
    nl: "wc-ontkalker",
    fr: "détartrant WC",
    de: "WC-Entkalker",
  },
  "nl-dish-yellow": {
    es: "lavavajillas líquido",
    nl: "afwasmiddel",
    fr: "liquide vaisselle",
    de: "Spülmittel",
  },
  "nl-handsoap-refill": {
    es: "jabón de manos",
    nl: "handzeep",
    fr: "savon pour les mains",
    de: "Handseife",
  },
  "nl-disinfectant-clear": {
    es: "desinfectante multisuperficie",
    nl: "desinfectiespray",
    fr: "désinfectant multi-surfaces",
    de: "Desinfektionsspray",
  },
};

const manifest = JSON.parse(readFileSync(join(repo, "photos/manifest.json"), "utf8"));
const byId = new Map(manifest.map((p) => [p.id, p]));
const out = join(repo, "tools/label-spike/out");
const newest = new Map();
for (const run of readdirSync(out)
  .filter((d) => /^\d{4}-/.test(d))
  .sort())
  for (const f of readdirSync(join(out, run)).filter(
    (f) => f.endsWith(".json") && f !== "run.json",
  )) {
    const r = JSON.parse(readFileSync(join(out, run, f), "utf8"));
    if (r.raw) newest.set(r.id, r.raw);
  }

const dir = join(repo, "apps/web/public/samples");
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const resize = (src, dst, edge, q) =>
  execFileSync(
    "sips",
    [
      "-Z",
      String(edge),
      "-s",
      "format",
      "jpeg",
      "-s",
      "formatOptions",
      String(q),
      join(repo, "photos", src),
      "--out",
      join(dir, dst),
    ],
    { stdio: "ignore" },
  );

const shelves = SHELVES.map((s) => ({
  id: s.id,
  name: s.name,
  items: s.ids.map((id) => {
    const m = byId.get(id);
    if (!newest.has(id) || !m) throw new Error(`no scan or photos for ${id}`);
    const front = m.front[0] ? `${id}-front.jpg` : null;
    if (front) resize(m.front[0], front, 480, 70);
    const backs = m.back.map((b, i) => {
      const name = `${id}-back-${i + 1}.jpg`;
      resize(b, name, 1600, 72);
      return name;
    });
    return { id, raw: newest.get(id), front, backs, names: NAMES[id] ?? {} };
  }),
}));
writeFileSync(join(dir, "shelves.json"), JSON.stringify(shelves));
const kb = Math.round(
  readdirSync(dir).reduce((n, f) => n + readFileSync(join(dir, f)).length, 0) / 1024,
);
console.log(`wrote ${shelves.map((s) => `${s.name}: ${s.items.length}`).join(", ")} (${kb} KB)`);
