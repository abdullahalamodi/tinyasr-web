// Keep the app shell available offline and provide cross-origin isolation on GitHub Pages.
// Model and WASM cache is managed by index.html with a separate asset-version key.
const SHELL = "tinyasr-shell-v2";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", ev => ev.waitUntil(self.clients.claim()));
function isolated(res) {
  if (res.status === 0) return res;
  const headers = new Headers(res.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
self.addEventListener("fetch", ev => {
  const req = ev.request;
  if (req.method !== "GET" || (req.cache === "only-if-cached" && req.mode !== "same-origin")) return;
  ev.respondWith((async () => {
    if (req.mode === "navigate" && new URL(req.url).origin === self.location.origin) {
      const cache = await caches.open(SHELL);
      const key = new URL("index.html", self.registration.scope).href;
      try {
        const res = await fetch(req);
        if (res.ok) await cache.put(key, res.clone()).catch(() => {});
        return isolated(res);
      } catch (e) {
        const cached = await cache.match(key);
        if (cached) return isolated(cached);
        throw e;
      }
    }
    const url = new URL(req.url);
    if(url.origin===self.location.origin && url.pathname.startsWith(new URL("fonts/",self.registration.scope).pathname)){
      const cache = await caches.open(SHELL);
      const hit = await cache.match(req);
      if(hit) return isolated(hit);
      const res = await fetch(req);
      if(res.ok) await cache.put(req,res.clone()).catch(()=>{});
      return isolated(res);
    }
    return isolated(await fetch(req));
  })());
});
