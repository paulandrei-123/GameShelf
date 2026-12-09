// Filled in at build time by vite.config.ts.
const PREFIX = 'gameshelf-';
const CACHE = PREFIX + '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // Other projects of the same account share this origin: only touch our own caches.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    // Newest version when online, the saved one when there is no signal or it is too slow.
    event.respondWith(
      // no-cache: GitHub Pages lets browsers keep the page for 10 minutes, which would hide a new version.
      fetch(request.url, { cache: 'no-cache', signal: AbortSignal.timeout(3000) })
        .then((response) => (response.ok ? response : Promise.reject(new Error(String(response.status)))))
        .catch(async () => (await caches.match('./', { cacheName: CACHE })) ?? Response.error()),
    );
    return;
  }
  event.respondWith(caches.match(request, { cacheName: CACHE }).then((hit) => hit ?? fetch(request)));
});
