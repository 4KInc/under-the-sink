/* global navigator, caches */
// PWA check against a served build (default http://localhost:5180, e.g. `pnpm --filter web
// preview --port 5180`, or the live site): installable (Chrome's own installability check), the
// service worker controls the page, then OFFLINE: the shell loads, a sample shelf loads with its
// photos, the Add screen says it needs the internet, and a first-aid question is answered by plain
// code. Never calls a model: the cloud model host is blocked. Usage: node tools/pwa/check.mjs [url]
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(join(root, "tools/ask-eval/package.json"))("playwright-core");
const url = process.argv[2] ?? "http://localhost:5180/";
const profile = mkdtempSync(join(tmpdir(), "sink-pwa-"));
const results = [];
const ok = (name, pass, detail = "") => {
  results.push(pass);
  console.log(`${pass ? "pass" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const ctx = await chromium.launchPersistentContext(profile, {
  channel: "chrome",
  headless: true,
  locale: "en-US",
  viewport: { width: 412, height: 915 },
});
try {
  await ctx.route(/firebasevertexai\.googleapis\.com/, (r) => r.abort());
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller)))
    await page.reload({ waitUntil: "load" });
  ok(
    "service worker controls the page",
    await page.evaluate(() => !!navigator.serviceWorker.controller),
  );

  const cdp = await ctx.newCDPSession(page);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  ok(
    "installable (Chrome installability check)",
    installabilityErrors.length === 0,
    installabilityErrors.map((e) => e.errorId).join(", "),
  );
  const manifest = await cdp.send("Page.getAppManifest");
  ok(
    "manifest parsed without errors",
    manifest.errors.length === 0 && !!manifest.url,
    manifest.errors.map((e) => e.message).join("; "),
  );
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const c = await caches.open(keys.find((k) => k.startsWith("sink-")));
    return (await c.keys()).length;
  });
  ok("precache filled", cached > 10, `${cached} files`);

  // ---- offline from here on
  await ctx.setOffline(true);
  // Playwright's offline mode blocks requests but leaves navigator.onLine true; Chrome's own
  // network emulation flips it, as airplane mode does.
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  await page.reload({ waitUntil: "load" });
  ok("offline: app shell loads", await page.getByRole("heading", { level: 1 }).isVisible());
  // A first visit loaded the US sample shelf by itself (online, above); it's still there offline.
  await page.getByRole("heading", { name: "Your cleaning shelf", exact: true }).waitFor();
  ok(
    "offline: the first visit's sample shelf is still there",
    (await page.getByRole("button", { name: /^More for / }).count()) > 0,
  );
  const photos = await page.$$eval(".tile-photo img", (xs) =>
    Promise.all(
      xs.map((i) =>
        i.decode().then(
          () => i.naturalWidth > 0,
          () => false,
        ),
      ),
    ),
  );
  ok(
    "offline: sample shelf with photos",
    photos.length > 0 && photos.every(Boolean),
    `${photos.filter(Boolean).length}/${photos.length} photos`,
  );

  await page.getByRole("button", { name: "Add a product" }).first().click();
  ok(
    "offline: Add says it needs the internet",
    await page.getByText("You're offline. Reading a new label needs the internet").isVisible(),
  );
  await page.getByRole("button", { name: "Back to shelf" }).click();

  await page.getByRole("button", { name: /^Ask about/ }).click();
  const box = page.getByRole("textbox").first();
  await box.fill("My child swallowed some bleach, what do I do?");
  await box.press("Enter");
  const card = page.locator(".answer, article").first();
  await card.waitFor({ timeout: 15000 });
  const text = await card.innerText();
  ok(
    "offline: first aid answered (plain code)",
    /911/.test(text) && /1-800-222-1222/.test(text),
    text.length + " chars",
  );
  await page.screenshot({ path: join(root, "tools/pwa/out/offline.png") }).catch(() => undefined);
} finally {
  await ctx.close();
  rmSync(profile, { recursive: true, force: true });
}
const failed = results.filter((r) => !r).length;
console.log(failed ? `${failed} FAILED` : `all ${results.length} passed`);
process.exit(failed ? 1 : 0);
