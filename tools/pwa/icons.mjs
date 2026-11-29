// Renders the PWA icons from apps/web/public/icon.svg (the app's own mark) with headless Chrome:
// 192 and 512 px "any" icons and a 512 px maskable one (the mark inside the 80 % safe zone).
// Run: node tools/pwa/icons.mjs (needs playwright-core from tools/ask-eval and Chrome).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(join(root, "tools/ask-eval/package.json"));
const { chromium } = require("playwright-core");
const svg = readFileSync(join(root, "apps/web/public/icon.svg"), "utf8");
const PAPER = "#f5f2ec";

const page = (size, inset, bg) => `<!doctype html><html><body style="margin:0">
<div style="width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center">
<div style="width:${size - 2 * inset}px;height:${size - 2 * inset}px">${svg.replace(
  "<svg ",
  '<svg width="100%" height="100%" ',
)}</div></div></body></html>`;

const browser = await chromium.launch({ channel: "chrome", headless: true });
const p = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, inset, bg] of [
  ["icon-192.png", 192, 8, PAPER],
  ["icon-512.png", 512, 20, PAPER],
  // Maskable: launchers crop to a circle or squircle; keep the mark inside the middle 80 %.
  ["icon-maskable-512.png", 512, 92, PAPER],
]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(page(size, inset, bg));
  writeFileSync(
    join(root, "apps/web/public", name),
    await p.screenshot({ clip: { x: 0, y: 0, width: size, height: size } }),
  );
  console.log("wrote", name);
}
await browser.close();
