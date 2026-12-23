self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate')
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<meta name="viewport" content="width=device-width"><body style="font:20px system-ui;margin:10%"><h1>CoAE X</h1><p>Reconnect to view your private alumni network.</p><a href="/">Try again</a>',
            { headers: { 'Content-Type': 'text/html' } },
          ),
      ),
    )
})
