'use client'

import { useEffect } from 'react'

/**
 * Registers the service worker that makes the app installable as a PWA
 * and provides an offline fallback. Runs once on mount, client-side only.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (!('serviceWorker' in navigator)) return

    // In development the cached service worker serves stale build chunks, which
    // breaks React's streaming payload ("enqueueModel of null") after a rebuild.
    // Tear it down rather than register it — the PWA only matters in production.
    if (process.env.NODE_ENV === 'development') {
      navigator.serviceWorker.getRegistrations()
        .then((registrations) => registrations.forEach((r) => r.unregister()))
        .catch(() => {})
      if ('caches' in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {})
      }
      return
    }

    const onLoad = () => {
      navigator.serviceWorker
        // Always check the network for a newer sw.js, so fixes reach phones
        // on their next visit.
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch((err) => console.error('Service worker registration failed:', err))
    }

    if (document.readyState === 'complete') {
      onLoad()
    } else {
      window.addEventListener('load', onLoad)
      return () => window.removeEventListener('load', onLoad)
    }
  }, [])

  return null
}
