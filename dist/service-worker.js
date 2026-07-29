const CACHE = 'coffee-lab-0.5.0-beta.1';
const ASSETS = [
  "./",
  "./assets/apple-touch-icon-Bd4gbUmV.png",
  "./assets/apple-touch-icon.png",
  "./assets/icon-Cya5MshJ.svg",
  "./assets/icon.svg",
  "./assets/index-DJs0gjj4.css",
  "./assets/index-V8JEGRg3.js",
  "./assets/manifest-CAKVeks_.webmanifest",
  "./assets/module-BYvZYjov.js",
  "./index.html",
  "./manifest.webmanifest"
];
self.addEventListener('install', (event) => event.waitUntil(
  caches.open(CACHE)
    .then((cache) => cache.addAll(ASSETS))
    .then(() => self.skipWaiting())
));
self.addEventListener('activate', (event) => event.waitUntil(
  Promise.all([
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
    self.clients.claim()
  ])
));
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return response;
    }))
  );
});
