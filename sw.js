const CACHE_NAME = 'cudy-odm-shell-v2';
const PRECACHE = [
  './',
  './index.html',
  './shipment.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'no-cache' }))).catch(() => {}))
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

  // HTML navigations: Strict Network-First so auth/security updates always take effect immediately.
  // Fall back to cache only when genuinely offline / network fails.
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
        if (res && res.ok) {
          event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
        }
        return res;
      } catch (err) {
        const cached = await cache.match(req, { ignoreSearch: true }) || await cache.match('./index.html');
        if (cached) return cached;
        throw err;
      }
    })());
  }
});
