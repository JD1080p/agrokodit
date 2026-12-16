// Service worker de AgroKODIT: hace la app instalable y abre la interfaz aunque la red falle.
// Estrategia "red primero": siempre intenta traer la versión nueva; la copia guardada es solo respaldo.
// Las llamadas a la API (otro dominio) NO pasan por aquí: los datos siempre vienen del servidor.
const CACHE = 'agrokodit-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API u otros dominios: sin caché

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('/index.html')))
  );
});
