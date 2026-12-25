// Fresh from the network when there is one, the last copy when there isn't.
const KEEP = 'life-tickets';
const SHELL = ['./', 'style.css', 'app.js', 'firebase.js', 'manifest.webmanifest', 'icon-192.png', 'firebase-config.json', '/__/firebase/init.json'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(KEEP).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => { /* only one of the two settings files exists */ }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/__/') && u.pathname !== '/__/firebase/init.json') return; // Google sign-in pages
  e.respondWith((async () => {
    const box = await caches.open(KEEP);
    try {
      const r = await fetch(e.request);
      if (r.ok) box.put(e.request, r.clone());
      return r;
    } catch (err) {
      const kept = await box.match(e.request, { ignoreSearch: true });
      if (kept) return kept;
      throw err;
    }
  })());
});
