const CACHE_NAME = 'cudy-odm-shell-v1';
const PRECACHE = [
  './',
  './index.html',
  './shipment.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function pruneOldVersions(cache, url) {
  try {
    const keys = await cache.keys();
    await Promise.all(
      keys
        .filter((req) => {
          const u = new URL(req.url);
          return u.origin === url.origin && u.pathname === url.pathname && u.search !== url.search;
        })
        .map((req) => cache.delete(req))
    );
  } catch {}
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // Versioned static assets (?v=...): Cache-First for instant mobile startup
  if (url.searchParams.has('v')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res && res.ok) {
        event.waitUntil(cache.put(req, res.clone()).then(() => pruneOldVersions(cache, url)));
      }
      return res;
    })());
    return;
  }

  // HTML navigations: Fast Network-First (600ms race against cache on slow mobile networks)
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true }) || await cache.match('./index.html');
      const netPromise = fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
        return res;
      });
      if (!cached || req.cache === 'reload') {
        try { return await netPromise; }
        catch (err) { if (cached) return cached; throw err; }
      }
      event.waitUntil(netPromise.catch(() => {}));
      const race = await Promise.race([
        netPromise.catch(() => null),
        new Promise((resolve) => setTimeout(() => resolve(null), 600)),
      ]);
      return race || cached;
    })());
  }
});
