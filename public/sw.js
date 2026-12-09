// Book Club service worker: shows push notifications, opens the right page
// when one is tapped, and keeps a copy of the pages you've opened so the app
// still shows something with no signal.

const PAGES = 'pages-v1'
const OFFLINE_URL = '/offline.html'
// How many club updates have arrived since the app was last opened; shown as
// the red number on the home-screen icon. The app deletes this when it opens.
const UNSEEN = 'unseen-v1'

async function bumpUnseen() {
  if (!self.navigator.setAppBadge) return
  try {
    const cache = await caches.open(UNSEEN)
    const saved = await cache.match('/count')
    const count = (saved ? Number(await saved.text()) || 0 : 0) + 1
    await cache.put('/count', new Response(String(count)))
    await self.navigator.setAppBadge(count)
  } catch {
    // The badge is a nicety; the notification still shows.
  }
}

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
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== UNSEEN).map((k) => caches.delete(k))))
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
  event.waitUntil(
    Promise.all([
      data.mark ? bumpUnseen() : null,
      self.registration.showNotification(data.title || 'Book Club', {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: data.tag,
        data: { url: data.url || '/' },
      }),
    ])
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
