/* Nexora offline policy: only explicitly public static assets are cached.
   Never cache live navigations, RSC payloads, APIs, account info, or user records. */
const CACHE = "nexora-offline-v2";
const PUBLIC_FILES = [
  "/offline.html",
  "/offline.css",
  "/offline-tools.js",
  "/icons/nexora-192.png",
  "/icons/nexora-512.png",
  "/icons/nexora-maskable-512.png",
  "/icons/apple-touch-icon.png",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(
        PUBLIC_FILES.map(
          (p) => new Request(p, { credentials: "omit", cache: "reload" }),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith("nexora-offline-") && k !== CACHE)
          .map((k) => caches.delete(k)),
      );
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          /* Network-first remains available. */
        }
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    req.destination === "iframe" ||
    req.destination === "frame" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    req.headers.has("RSC") ||
    req.headers.get("accept")?.includes("text/x-component")
  )
    return;
  if (PUBLIC_FILES.includes(url.pathname) && !url.search) {
    event.respondWith(
      (async () => {
        const cached = await (await caches.open(CACHE)).match(url.pathname);
        return cached || fetch(req);
      })(),
    );
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const original = await event.preloadResponse;
          return original || (await fetch(req));
        } catch {
          return (
            (await (await caches.open(CACHE)).match("/offline.html")) ||
            new Response("You are offline. Reconnect to open Nexora.", {
              status: 503,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store",
              },
            })
          );
        }
      })(),
    );
  }
});
