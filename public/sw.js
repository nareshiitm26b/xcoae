self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate')
    e.respondWith(
      fetch(e.request).catch(
        () =>
          new Response(
            '<meta name="viewport" content="width=device-width"><body style="font:20px system-ui;margin:10%"><h1>XCoAE</h1><p>Reconnect to view your private alumni network.</p><a href="">Try again</a>',
            { headers: { 'Content-Type': 'text/html' } },
          ),
      ),
    )
})
self.addEventListener('push', (e) => {
  const { kind, staff } = e.data?.json() || {}
  const body =
    {
      posts: 'New post or reply',
      groups: 'New group message',
      security: 'New account activity',
      birthdays: 'Someone has a birthday today. Open XCoAE to see who.',
      mentions: 'You were mentioned',
    }[kind] || 'New activity'
  e.waitUntil(
    self.registration.showNotification('XCoAE', {
      body,
      icon: '/icon-192.png',
      badge: '/badge-96.png',
      data: { staff },
      ...(kind === 'birthdays' ? { tag: 'xcoae-birthdays' } : {}),
    }),
  )
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const path = e.notification.data?.staff ? '/admin/' : '/'
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      const target = windows.find((w) => new URL(w.url).pathname === path)
      if (target) {
        await target.focus()
        target.postMessage({ type: 'open-alerts' })
        return
      }
      return self.clients.openWindow(path + '#alerts')
    })(),
  )
})
