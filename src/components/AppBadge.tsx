'use client'

import { useEffect } from 'react'

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

/**
 * The red number on the home-screen icon counts club updates (a new book,
 * someone finishing, the finish date) that arrived while the app was closed;
 * the service worker adds to it. Opening or coming back to the app clears it.
 *
 * `count` is how many finished books the member still hasn't rated, shown in
 * the browser tab.
 */
export default function AppBadge({ count }: { count: number }) {
  useEffect(() => {
    const clear = () => {
      if (document.visibilityState !== 'visible') return
      ;(navigator as BadgeNavigator).clearAppBadge?.().catch(() => {})
      if ('caches' in window) caches.delete('unseen-v1').catch(() => {})
    }
    clear()
    document.addEventListener('visibilitychange', clear)
    return () => document.removeEventListener('visibilitychange', clear)
  }, [])

  // The same number in the browser tab, like "(2) History · Book Club". Page
  // changes rewrite the title, so it's put back each time.
  useEffect(() => {
    const prefix = count > 0 ? `(${count}) ` : ''
    const apply = () => {
      const bare = document.title.replace(/^\(\d+\) /, '')
      if (document.title !== prefix + bare) document.title = prefix + bare
    }
    apply()
    const observer = new MutationObserver(apply)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [count])
  return null
}
