/* =====================================================
   sw.js  -  the service worker. It lets the app open offline.

   How it works: the first time someone opens the app, it saves
   a copy of the app files on their phone. After that, the app
   opens instantly from that copy, even with no internet, and
   quietly checks for a newer version in the background.

   IMPORTANT: every time you change index.html, style.css or app.js,
   also change the number in CACHE_NAME below (gdt-v2, gdt-v3, ...).
   That tells phones to download the new files.
   ===================================================== */
const CACHE_NAME = 'gdt-v1';

const SHELL = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png'
];

// Save the app files when the worker is installed
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

// Delete copies saved by older versions
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Answer from the saved copy first (fast, works offline), and refresh it from the network
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  event.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(req).then(cached => {
        const fresh = fetch(req)
          .then(res => {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached || cache.match('index.html'));
        return cached || fresh;
      })
    )
  );
});
