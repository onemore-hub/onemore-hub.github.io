// Keeps the app shell on the device so it opens instantly; data always comes live from the server.
const V = 'om-v46', SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== 'om-push').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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

// A push arrived (the app may be closed): ask the server for this phone's messages and show them.
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let items = [];
    try { const j = e.data && e.data.json(); if (j && j.title) items = [j]; } catch (err) {}   // the text came inside the push
    if (!items.length) try {
      const hit = await (await caches.open('om-push')).match(self.location.origin + '/om-push-key');
      const cfg = hit ? await hit.json() : null;
      if (cfg && cfg.key && cfg.api) {
        const r = await fetch(cfg.api, {method: 'POST', body: JSON.stringify({fn: 'pushInbox', args: [cfg.key]})});
        const j = await r.json(); if (j && j.ok && Array.isArray(j.r)) items = j.r;
      }
    } catch (err) {}
    if (!items.length) items = [{title: 'One More', body: 'You have something new. Tap to open.', tag: 'om-new'}];
    const cs = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    cs.forEach((c) => c.postMessage({refresh: 1}));
    await Promise.all(items.slice(-4).map((m) => self.registration.showNotification(m.title || 'One More', {
      body: m.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: m.tag || ('om' + (m.at || Date.now())), renotify: true, data: {go: m.go || null}})));
  })());
});
