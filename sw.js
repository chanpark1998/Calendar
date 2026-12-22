// Today app: opens instantly from a saved copy, then refreshes that copy in the background.
// Only the page itself is cached. Calls to Google (your Apps Script) always go to the network.
// Version checks (?check=) and update reloads (?v=) always go to the network too, so new versions
// arrive the same way they do now.
const CACHE = "today-shell-v1";

self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("today-shell-") && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Google, fonts, everything else: untouched
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("/index.html");
  if (!isPage) return;
  if (url.searchParams.has("check") || url.searchParams.has("v")) {
    // version check or update reload: straight to the network, and keep the fresh copy
    e.respondWith((async () => {
      const res = await fetch(req, { cache: "no-store" });
      if (res.ok && url.searchParams.has("v")) { const c = await caches.open(CACHE); c.put(scopeIndex(), res.clone()); }
      return res;
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const cached = await c.match(scopeIndex());
    const fresh = fetch(req, { cache: "no-cache" }).then(res => {
      if (res.ok) c.put(scopeIndex(), res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(fresh); return cached; }     // instant: saved copy now, refresh in the background
    const res = await fresh;
    return res || new Response("Offline and no saved copy yet.", { status: 503, headers: { "Content-Type": "text/plain" } });
  })());
});

function scopeIndex() { return new URL("./", self.registration.scope).href; }
