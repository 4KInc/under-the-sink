/**
 * Writes dist/sw.js after the build: a hand-written service worker with the build's file list.
 * Offline: the app shell, the sample shelves and plain-code first aid work; reading a new label
 * (the cloud) and Firebase requests are never intercepted.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Plugin } from "vite";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

/** Never precached: the worker itself, source maps, dotfiles. */
const SKIP = (path: string) =>
  path === "sw.js" || path.endsWith(".map") || path.split("/").some((s) => s.startsWith("."));

export function serviceWorker(): Plugin {
  let outDir = "dist";
  let base = "/";
  return {
    name: "sink-service-worker",
    apply: "build",
    configResolved(c) {
      outDir = c.build.outDir.startsWith("/") ? c.build.outDir : join(c.root, c.build.outDir);
      base = c.base;
    },
    closeBundle() {
      const hash = createHash("sha256");
      const urls: string[] = [];
      for (const p of files(outDir).sort()) {
        const path = relative(outDir, p).split(sep).join("/");
        if (SKIP(path)) continue;
        hash.update(path).update(readFileSync(p));
        // index.html is served at the base (Hosting's clean URLs redirect /index.html).
        urls.push(path === "index.html" ? base : base + path);
      }
      const version = hash.digest("hex").slice(0, 12);
      const template = readFileSync(join(import.meta.dirname, "sw.template.js"), "utf8");
      const sw = template
        .replace("const VERSION = __VERSION__;", `const VERSION = ${JSON.stringify(version)};`)
        .replace("const BASE = __BASE__;", `const BASE = ${JSON.stringify(base)};`)
        .replace("const PRECACHE = __PRECACHE__;", `const PRECACHE = ${JSON.stringify(urls)};`)
        .replace(/^\/\* global .*\*\/\n/, "");
      // A placeholder left in would make the worker fail to evaluate (no install, no offline).
      if (/__(VERSION|BASE|PRECACHE)__/.test(sw)) throw new Error("sw.js: placeholder not filled");
      writeFileSync(join(outDir, "sw.js"), sw);
    },
  };
}
