// Service Worker – Streckenkunde (bei Änderungen VERSION hochzählen)
const VERSION = 'v7';
const CACHE = 'streckenkunde-' + VERSION;
const ASSETS = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png'];
const FONTS = 'https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;600;700&display=swap';

// Nur im eigenen Cache suchen (andere Apps auf derselben Domain haben eigene Caches)
const own = async (req) => (await caches.open(CACHE)).match(req);

// no-cache/reload: GitHub Pages lässt den Browser sonst bis zu 10 Minuten alte Dateien zeigen
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })));
    try { await cache.put(FONTS, await fetch(new Request(FONTS, { mode: 'no-cors' }))); } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('streckenkunde-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !/^https?:$/.test(new URL(req.url).protocol)) return;
  if (new URL(req.url).hostname === 'generativelanguage.googleapis.com') return; // KI-Anfragen nie zwischenspeichern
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
  event.respondWith((async () => {
    const cached = await own(req);
    const net = fetch(req).then(async (res) => {
      if (res && (res.ok || res.type === 'opaque')) (await caches.open(CACHE)).put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    return cached || (await net) || Response.error();
  })());
});
