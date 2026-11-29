/* global __VERSION__, __BASE__, __PRECACHE__, self, caches, Request, URL, fetch, Response */
/* Under the Sink service worker (generated at build time from apps/web/pwa/sw.template.js). */
const VERSION = __VERSION__;
const BASE = __BASE__;
const PRECACHE = __PRECACHE__;
const CACHE = `sink-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("sink-") && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Same origin, GET only: Firebase, App Check and the cloud model are never touched.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    // Network first, so a new version shows when online; the cached shell when offline.
    event.respondWith(
      fetch(req).catch(() =>
        caches
          .open(CACHE)
          .then((c) => c.match(BASE, { ignoreVary: true }))
          .then((r) => r || Response.error()),
      ),
    );
    return;
  }

  // Build files are content-hashed or versioned with this worker: cache first.
  event.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(req, { ignoreSearch: true, ignoreVary: true }))
      .then((hit) => hit || fetch(req)),
  );
});
