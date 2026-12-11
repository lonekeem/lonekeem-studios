/* After the Quiet PWA — v1.9.218
   Network-first so a new Pages deploy is not stuck behind a cache.
   version.json and HTML documents are never cached and always fetched with no-store.
   The cache name is bumped every release so activate() drops old caches. */
const CACHE = 'atq-1.9.218';
const noStore = (url) => {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/+$/, '/') ;
    if (/version\.json$/i.test(u.pathname)) return true;
    if (/\/sw\.js$/i.test(u.pathname)) return true;
    if (u.searchParams.has('atqcheck') || u.searchParams.has('atq')) return true;
    if (u.pathname.endsWith('/') || /\/index\.html$/i.test(u.pathname) || u.pathname.endsWith('/lonekeem-studios') || u.pathname.endsWith('/lonekeem-studios/')) return true;
    const dest = ''; // request.destination checked at fetch time
    return false;
  } catch (e) { return false; }
};
self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const bypass = noStore(req.url) || req.destination === 'document' || req.mode === 'navigate';
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req, bypass ? { cache: 'no-store' } : undefined);
      if (!bypass && fresh && fresh.ok && new URL(req.url).origin === self.location.origin) {
        const copy = fresh.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return fresh;
    } catch (e) {
      if (bypass) throw e;
      const hit = await caches.match(req);
      if (hit) return hit;
      throw e;
    }
  })());
});
// AQG-122: tapping a notification shown through the service worker (Android Chrome) brings the game tab back.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { try { c.postMessage({ atqNotifyTap: event.notification.data || {} }); } catch (e) { /* ignore */ } return c.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow(self.registration.scope) : null;
  }));
});
