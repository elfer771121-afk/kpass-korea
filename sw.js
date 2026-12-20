/* K-FreePass — service worker (static app shell, $0 hosting)
 * Bump VERSION whenever you change any shell file so installed clients refresh their cache.
 */
const VERSION = 'v1.1.44';
const CACHE = `kpass-${VERSION}`;
const SCOPE = self.registration.scope;

/* App shell only. The SEO files (robots.txt, sitemap.xml, v1.1.41) are crawl
 * documents for search engines, not app assets: they stay out of PRECACHE and
 * are never needed offline, so the service worker does not cache them. */

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './config.js',
  './i18n.js',
  './lang/ko.js',
  './lang/ja.js',
  './lang/zh.js',
  './manifest.json',
  './icons/icon.svg',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png'
].map((path) => new URL(path, SCOPE).href);

const INDEX_URL = new URL('./index.html', SCOPE).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('kpass-') && key !== CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle our own static files. AdSense, affiliate links and map links go straight to the network.
  if (url.origin !== self.location.origin) return;

  // Page navigations: network first so online visitors get fresh HTML; cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(INDEX_URL, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(INDEX_URL).then((cached) => cached || caches.match(new URL('./', SCOPE).href))
        )
    );
    return;
  }

  // Static assets: serve from cache, then refresh it in the background (stale-while-revalidate).
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
