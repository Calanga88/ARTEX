// ARTEX PWA service worker.
//
// Strategy is deliberately conservative because the app ships as a static export
// that is rebuilt and redeployed in place (`./update.sh`):
//   • Navigations + the Next app shell (HTML / RSC) → NETWORK-FIRST. After an
//     update the newest UI is always fetched; the cache is only a fallback when
//     offline, so the console never serves a stale build while the backend has
//     already migrated.
//   • Hashed build assets under /_next/static and icons/images → CACHE-FIRST
//     (immutable; the hash changes on rebuild so stale copies are never reused).
//   • /api/* → never touched; always hits the network (live pentest data + SSE).
//
// Bump CACHE_VERSION to force old caches out on the next activation.
const CACHE_VERSION = "artex-v1";
const RUNTIME = `${CACHE_VERSION}-runtime`;
const SHELL = `${CACHE_VERSION}-shell`;

self.addEventListener("install", (event) => {
  // Take over as soon as the new worker is ready.
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL).then((cache) =>
      cache.addAll(["/manifest.webmanifest", "/icon-192.png", "/icon-512.png"]).catch(() => undefined),
    ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith(CACHE_VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:png|svg|jpg|jpeg|webp|gif|ico|woff2?|ttf|otf)$/.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Only handle same-origin requests; let the network handle the rest.
  if (url.origin !== self.location.origin) return;
  // Never intercept the live API (REST + SSE streams).
  if (url.pathname.startsWith("/api/")) return;

  // Cache-first for immutable, hashed assets.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            const copy = res.clone();
            caches.open(RUNTIME).then((c) => c.put(request, copy)).catch(() => undefined);
            return res;
          }),
      ),
    );
    return;
  }

  // Network-first for navigations and everything else (HTML / RSC app shell).
  const isNavigation = request.mode === "navigate" || request.destination === "document";
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (isNavigation) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(request, copy)).catch(() => undefined);
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isNavigation) {
          const shell = await caches.match("/function/tasks/");
          if (shell) return shell;
        }
        return Response.error();
      }),
  );
});
