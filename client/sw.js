// Keeps the whole game on the device, so it opens and plays with no signal. vite.config.ts fills
// in the two lines below at build time; a new build is a new cache, and the old one goes.
const CACHE = 'water-taxi-__VERSION__';
const FILES = ['__FILES__'];

const known = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'no-cache' })))) /* not the copy the browser may still hold of the last version */.then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other games may share this origin: only our own old caches are ours to delete.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('water-taxi-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    // The newest page if it comes soon, else the one kept here.
    const kept = () => caches.match('./', { cacheName: CACHE });
    const late = new Promise((r) => setTimeout(r, 4000)).then(kept);
    const fresh = fetch(request, { cache: 'no-cache' }).then((r) => (r.ok ? r : kept().then((k) => k ?? r)), kept);
    e.respondWith(Promise.race([fresh, late]).then((r) => r ?? fresh).then((r) => r ?? Response.error()));
    return;
  }
  // Everything else either belongs to this build, or is none of our business (the multiplayer server).
  if (known.has(request.url)) e.respondWith(caches.match(request, { cacheName: CACHE }).then((r) => r ?? fetch(request)));
});
