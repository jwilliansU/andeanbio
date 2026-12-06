// AndeanBio-AI · service worker: guarda la plataforma para usarla sin internet en campo.
// Al cambiar archivos, sube el número de versión para que los celulares descarguen lo nuevo.
const VERSION = "andeanbio-v2";
const ARCHIVOS = [
  "./", "index.html", "styles.css", "app.js", "i18n.js", "manifest.webmanifest",
  "datos/datos_moray.csv", "datos/datos_demo.csv", "datos/clima_moray.csv",
  "iconos/icono-192.png", "iconos/icono-512.png", "iconos/apple-touch-icon.png"
];

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.origin !== location.origin) return;
  // Datos: primero internet (lo más reciente), si no hay señal, la copia guardada
  if (url.pathname.endsWith(".csv")) {
    ev.respondWith(
      fetch(ev.request).then((r) => {
        const copia = r.clone();
        caches.open(VERSION).then((c) => c.put(ev.request, copia));
        return r;
      }).catch(() => caches.match(ev.request, { ignoreSearch: true }))
    );
    return;
  }
  // Resto: copia guardada al instante y actualización en segundo plano
  ev.respondWith(
    caches.match(ev.request, { ignoreSearch: true }).then((guardado) => {
      const red = fetch(ev.request).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSION).then((c) => c.put(ev.request, copia)); }
        return r;
      }).catch(() => guardado || caches.match("index.html"));
      return guardado || red;
    })
  );
});
