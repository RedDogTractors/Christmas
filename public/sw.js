// Wishbook service worker: lets the site install to a home screen.
// It deliberately caches nothing, so lists and claims are always current.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Wishbook</title><body style="font-family:system-ui;padding:2rem;background:#F3F6F2;color:#16241C">' +
        '<h1 style="font-weight:400">You’re offline</h1><p>Wishbook needs a connection. Try again when you’re back online.</p>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      ),
    ),
  );
});
