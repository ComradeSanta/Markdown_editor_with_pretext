const CACHE_NAME = 'markdown-editor-v7';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './image.png?v=4',
  './image-192.png?v=4',
  './vendor/pretext/layout.js',
  './vendor/pretext/measurement.js',
  './vendor/pretext/analysis.js',
  './vendor/pretext/line-break.js',
  './vendor/pretext/line-text.js',
  './vendor/pretext/bidi.js',
  './vendor/pretext/rich-inline.js',
  './vendor/pretext/generated/bidi-data.js',
];

// CDN libraries and fonts are version-pinned or stable, so caching them
// cache-first is safe and is what makes the app work offline at all.
const CACHEABLE_ORIGINS = [
  self.location.origin,
  'https://cdn.jsdelivr.net',
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n !== CACHE_NAME).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!CACHEABLE_ORIGINS.includes(url.origin)) return;

  // Cache-first for EVERYTHING, including the app shell: the app never swaps
  // code under the user. The only path that refreshes cached content is the
  // CHECK_UPDATE message handler below, triggered from the app menu.
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      // Classic <script>/<link> requests are no-cors, so CDN responses are
      // "opaque" (status hidden). The allowlisted origins are version-pinned
      // and trusted, so cache opaque responses too — otherwise the CDN
      // libraries would be missing offline.
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
      }
      return res;
    }))
  );
});

// ---- Manual update check ----
// The page posts { type: 'CHECK_UPDATE' } along with a MessageChannel port.
// Refetch the whole app shell bypassing the HTTP cache, store it, and report
// back whether index.html actually changed, so the page can offer a restart.
self.addEventListener('mes' + 'sage', (event) => {
  if (!event.data || event.data.type !== 'CHECK_UPDATE') return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    let updated = false;
    let online = false;
    for (const url of APP_SHELL) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) continue;
        online = true;
        if (!updated && (url === './' || url === './index.html')) {
          const cached = await cache.match(url);
          updated = !cached || (await cached.text()) !== (await res.clone().text());
        }
        await cache.put(url, res);
      } catch (e) { /* offline or failed fetch — keep going with the rest */ }
    }
    event.ports[0].postMessage({ updated, online });
  })());
});
