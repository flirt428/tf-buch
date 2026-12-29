// Service Worker – Tf-Fahrzeugbuch
// Bei Änderungen an der App: VERSION hochzählen, dann holen sich die Geräte die neue Version.
const VERSION = 'v14';
const CACHE = 'tf-fahrzeugbuch-' + VERSION;

const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

// Externe Bibliotheken (werden beim Installieren vorab geholt, damit die App offline läuft)
const CDN_ASSETS = [
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/lucide@latest',
  'https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;600;700;800&display=swap'
];

// Nur im eigenen Cache suchen (andere Apps auf derselben Domain haben eigene Caches)
const own = async (req) => (await caches.open(CACHE)).match(req);

// no-cache/reload: GitHub Pages lässt den Browser sonst bis zu 10 Minuten alte Dateien zeigen
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(LOCAL_ASSETS.map((u) => new Request(u, { cache: 'reload' })));
    await Promise.all(CDN_ASSETS.map(async (url) => {
      try {
        const res = await fetch(new Request(url, { mode: 'no-cors' }));
        await cache.put(url, res);
      } catch (e) { /* offline beim Installieren: wird später beim ersten Aufruf nachgeholt */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('tf-fahrzeugbuch-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol)) return;

  // Auftragsbuch und Streckenkunde haben eigene Service Worker: nicht in den Cache dieser App mischen
  if (/\/(Auftragsbuch|Streckenkunde)\//.test(url.pathname)) return;

  // Seitenaufrufe: erst Netz (damit Updates ankommen), sonst Cache
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-cache' });
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch (e) {
        return (await own('./index.html')) || (await own('./')) || Response.error();
      }
    })());
    return;
  }

  // Alles andere (lokale Dateien, CDN, Schriften): Cache zuerst, im Hintergrund aktualisieren
  event.respondWith((async () => {
    const cached = await own(req);
    const network = fetch(req).then(async (res) => {
      if (res && (res.ok || res.type === 'opaque')) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
