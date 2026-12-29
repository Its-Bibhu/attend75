const CACHE_NAME = 'attend75-v5';
const APP_SHELL = [
  '/',
  '/index.html',
  '/css/hub.css',
  '/js/hub-tools.js',
  '/js/hub.js',
  '/attend75',
  '/attend75/index.html',
  '/css/styles.css',
  '/js/firebase-config.js',
  '/js/calc.js',
  '/js/store.js',
  '/js/ui.js',
  '/js/app.js',
  '/manifest.json',
  '/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          if (url.pathname.startsWith('/attend75')) return caches.match('/attend75/index.html');
          return caches.match('/index.html');
        })
      )
  );
});
