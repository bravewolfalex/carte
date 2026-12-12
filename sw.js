// Cache dell'app per l'uso offline. I dati (api.github.com) non passano da qui.
const CACHE = 'carte-v3';
const CDN = 'https://cdn.jsdelivr.net';
const SHELL = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === CDN || (u.hostname === 'www.google.com' && u.pathname === '/s2/favicons')) {
    // Librerie con versione fissa e loghi: cache-first (i loghi restano visibili offline).
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(e.request)) ||
      fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (u.origin !== location.origin) return;
  // App: apre subito dalla cache, aggiorna in background.
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
