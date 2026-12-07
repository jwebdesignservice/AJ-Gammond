// AJ Gammond service worker: makes the app installable and shows an offline
// page when there is no signal.
//
// It only ever stores the offline page, the app icons and Next.js build files
// (/_next/static/, whose names change with every release). Pages and the page
// data the app fetches as you move around it are never stored: they belong to
// whoever is signed in and must always be current.
//
// Bump CACHE_VERSION to clear what devices have stored. ajg-v1 also stored
// page data, so v2 removes it.
const CACHE_VERSION = 'ajg-v2'
const PRECACHE = [
  '/offline.html',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

/** Files that are safe to keep: they are the same for everyone. */
function isStoredAsset(url) {
  return url.pathname.startsWith('/_next/static/') || PRECACHE.includes(url.pathname)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  // Only same-origin GETs. Supabase, form posts and server actions go
  // straight to the network.
  if (request.method !== 'GET') return
  if (url.origin !== self.location.origin) return

  // Opening a page: always from the network, with the offline page as the
  // fallback. Nothing is stored.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html'))
    )
    return
  }

  // Everything else that is not a build file or icon (page data, API routes,
  // images, the manifest) is left to the browser.
  if (!isStoredAsset(url)) return

  // Build files and icons: answer from storage when we have them, and refresh
  // the stored copy in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone()
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)
      return cached || network
    })
  )
})
