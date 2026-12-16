// Service Worker von Malzatlas: speichert nur die eigene App-Oberfläche.
// Kartenkacheln von OpenStreetMap werden bewusst NICHT vorab oder offline gespeichert (Tile Usage Policy).
const VERSION = 'malzatlas-__VERSION__';
const SHELL = __SHELL__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('malzatlas-') && k !== VERSION && k !== 'malzatlas-daten').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // fremde Hosts (Karten, Kataloge) nie cachen
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))));
    return;
  }
  // Ortsdaten: beim ersten Gebrauch speichern, danach offline verfügbar
  if (url.pathname.endsWith('/data/cities.tsv')) {
    e.respondWith(caches.open('malzatlas-daten').then(async (c) => (await c.match(e.request)) || fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
