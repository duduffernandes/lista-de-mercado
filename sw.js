// Guarda os arquivos do app (e as bibliotecas/fontes) para abrir rápido e funcionar sem internet.
// Os dados vêm do Supabase; sem rede, o app usa a cópia salva no aparelho.
const CACHE = "feira-v4";
const ASSETS = [
  "./", "index.html", "style.css", "config.js", "js/app.js", "js/catalog.js", "js/logic.js", "js/store.js", "js/recipes.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png",
];
const CDN = ["https://cdn.jsdelivr.net", "https://fonts.googleapis.com", "https://fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const own = url.origin === location.origin;
  const cdn = CDN.some((o) => url.href.startsWith(o));
  if (!own && !cdn) return; // Supabase e o resto: direto para a rede
  if (cdn) {
    // bibliotecas e fontes não mudam: cache primeiro
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      }))
    );
    return;
  }
  // arquivos do app: rede primeiro (para receber atualizações), cache se estiver offline
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
