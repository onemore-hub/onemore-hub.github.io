// Keeps the app shell on the device so it opens instantly; data always comes live from the server.
const V = 'om-v34', SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // API calls go straight to the network
  if (e.request.mode === 'navigate') {   // the page itself: newest first, the saved copy only when offline
    e.respondWith(fetch(new Request(e.request.url, {cache: 'no-store'})).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then((x) => x || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.open(V).then((c) => c.match(e.request).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;   // show the saved copy at once, refresh it in the background
  })));
});

// Tapping a notification opens the app (or brings it to the front)
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const go = (e.notification.data && e.notification.data.go) || null;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { if (go) c.postMessage({go}); return c.focus(); }
    return self.clients.openWindow(go ? './#go=' + encodeURIComponent(JSON.stringify(go)) : './');
  }));
});
