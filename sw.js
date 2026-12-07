// AndeanBio-AI · service worker: guarda la plataforma para usarla sin internet en campo.
// Con internet siempre carga primero la versión más reciente; sin internet usa la copia guardada.
const VERSION = "andeanbio-v12";
const ARCHIVOS = [
  "./", "index.html", "styles.css", "app.js", "i18n.js", "manifest.webmanifest",
  "datos/datos_moray.csv", "datos/datos_demo.csv", "datos/clima_moray.csv",
  "xlsx.full.min.js", "datos/registro_campo.xlsx"
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(VERSION).then((c) => Promise.all(ARCHIVOS.map((a) => c.add(a).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/fotos/")) return; // fotos y videos: siempre desde la red, sin ocupar memoria del celular
  ev.respondWith(
    fetch(ev.request).then((r) => {
      if (r.status === 200) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(ev.request, copia)); }
      return r;
    }).catch(() => caches.match(ev.request, { ignoreSearch: true }).then((g) => g || caches.match("index.html")))
  );
});
