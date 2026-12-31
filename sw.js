// Keep the app shell available offline and provide cross-origin isolation on GitHub Pages.
// Model and WASM cache is managed by index.html with a separate asset-version key.
const SHELL = "tinyasr-shell-v8";
// Preserve already cached, unchanged binary models/runtime from v4.
const ASSETS = "tinyasr-shell-v4";
self.addEventListener("install", ev => ev.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  const paths = ["index.html","flat.css","model-nav.css","model-nav.js","whisper/index.html","whisper/app.js","whisper/manifest.json","tts/index.html","tts/app.js?v=3","tts/presets.json","tts/manifest.json","mixed/index.html","mixed/app.js?v=1","mixed/manifest.json","mixed/worker.js?v=1","mixed/vendor/phonemizer.js","mixed/licenses.html",
    "fonts/IBMPlexSansArabic-Regular.ttf","fonts/IBMPlexSansArabic-Medium.ttf","fonts/IBMPlexSansArabic-Bold.ttf"];
  await Promise.all(paths.map(async path => {
    const url = new URL(path,self.registration.scope).href;
    try { const response = await fetch(url); if(response.ok) await cache.put(url,response); } catch {}
  }));
  await self.skipWaiting();
})()));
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
      const scope = new URL(self.registration.scope);
      const requested = new URL(req.url);
      const path = requested.pathname.slice(scope.pathname.length);
      const key = new URL(!path ? "index.html" : path.endsWith("/") ? path+"index.html" : path,scope).href;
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
    if(url.origin===self.location.origin && (url.pathname.startsWith(new URL("fonts/",self.registration.scope).pathname) || url.pathname.startsWith(new URL("tts/",self.registration.scope).pathname) || url.pathname.startsWith(new URL("whisper/",self.registration.scope).pathname) || url.pathname.startsWith(new URL("mixed/",self.registration.scope).pathname) || ["flat.css","model-nav.css","model-nav.js"].some(p=>url.pathname===new URL(p,self.registration.scope).pathname))){
      const binary = ["tts/models/","tts/runtime/","tts/frontend/","whisper/models/","whisper/runtime/","mixed/models/","mixed/runtime/"].some(p => url.pathname.startsWith(new URL(p,self.registration.scope).pathname));
      const cache = await caches.open(binary ? ASSETS : SHELL);
      const hit = await cache.match(req);
      if(hit) return isolated(hit);
      if(binary && req.headers?.get("X-TinyASR-Download") !== "1")
        return new Response("Download the required files first.", {status:409});
      const res = await fetch(req);
      // The page streams the explicit binary download into Cache Storage and reports progress.
      if(!binary && res.ok) await cache.put(req,res.clone()).catch(()=>{});
      return isolated(res);
    }
    return isolated(await fetch(req));
  })());
});
