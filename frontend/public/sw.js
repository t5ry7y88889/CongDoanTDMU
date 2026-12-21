// SERVICE WORKER - PWA CACHING FOR TDMU TRADE UNION PORTAL (REACT SPA)
const CACHE_NAME = 'tdmu-union-cache-v10';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/portal.css',
  '/images/default-avatar.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // Bypass service worker for dynamic CMS APIs, admin pages, uploads, and streaming
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('admin') ||
    url.pathname.startsWith('/uploads/') ||
    url.pathname.includes('autopilot')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          const spaFallback = await caches.match('/index.html');
          if (spaFallback) return spaFallback;
        }
        return new Response('Network offline', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});
