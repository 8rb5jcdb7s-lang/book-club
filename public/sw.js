// Book Club service worker: shows push notifications, opens the right page
// when one is tapped, and keeps a copy of the pages you've opened so the app
// still shows something with no signal.

const PAGES = 'pages-v1'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add(OFFLINE_URL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// Only whole-page loads are touched, and the network always goes first: the
// saved copy is used only when the network fails.
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.mode !== 'navigate' || request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request)
        const landed = new URL(response.url || request.url).pathname
        if (landed === '/login') {
          // Signed out: forget the pages saved while signed in.
          const cache = await caches.open(PAGES)
          const keys = await cache.keys()
          await Promise.all(
            keys.filter((k) => new URL(k.url).pathname !== OFFLINE_URL).map((k) => cache.delete(k))
          )
        } else if (response.ok && !response.redirected) {
          const copy = response.clone()
          event.waitUntil(caches.open(PAGES).then((cache) => cache.put(request, copy)))
        }
        return response
      } catch {
        const cache = await caches.open(PAGES)
        return (
          (await cache.match(request)) ||
          (await cache.match(OFFLINE_URL)) ||
          new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } })
        )
      }
    })()
  )
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  if (typeof data.badge === 'number' && self.navigator.setAppBadge) {
    self.navigator.setAppBadge(data.badge).catch(() => {})
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Book Club', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag,
      data: { url: data.url || '/' },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data && event.notification.data.url) || '/'
  const url = new URL(path, self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        try {
          if ('navigate' in client) await client.navigate(url)
          if ('focus' in client) return await client.focus()
        } catch {
          // Fall through and open a fresh window instead.
        }
      }
      return self.clients.openWindow(url)
    })()
  )
})
