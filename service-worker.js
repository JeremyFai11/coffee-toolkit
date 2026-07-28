const CACHE = 'coffee-lab-v4-20260728-reference-library-3';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './logic.js', './reference-data.js', './manifest.webmanifest', './assets/icon.svg', './assets/apple-touch-icon.png'];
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
self.addEventListener('fetch', (event) => event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request))));
