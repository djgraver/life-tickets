// Fresh from the network when there is one, the last copy when there isn't.
// GitHub Pages lets browsers keep files for ten minutes, so 'no-cache' asks each time whether they have changed.
const KEEP = 'life-tickets';
const SHELL = ['./', 'style.css', 'app.js', 'firebase.js', 'manifest.webmanifest', 'icon-192.png', 'firebase-config.json', '/__/firebase/init.json'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(KEEP).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => { /* only one of the two settings files exists */ }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/__/') && u.pathname !== '/__/firebase/init.json') return; // Firebase's own pages
  e.respondWith((async () => {
    const box = await caches.open(KEEP);
    try {
      const page = e.request.mode === 'navigate';
      const r = await fetch(page ? e.request.url : e.request, page ? { cache: 'no-cache', redirect: 'manual' } : { cache: 'no-cache' });
      if (r.ok) box.put(u.origin + u.pathname, r.clone()); // one copy of each file, whatever version was asked for
      return r;
    } catch (err) {
      const kept = await box.match(e.request, { ignoreSearch: true });
      if (kept) return kept;
      throw err;
    }
  })());
});
