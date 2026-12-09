'use client'

import { useEffect } from 'react'

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

/**
 * Puts a number on the home-screen icon: how many finished books the member
 * still hasn't rated. Phones only show it once notifications are allowed.
 */
export default function AppBadge({ count }: { count: number }) {
  useEffect(() => {
    const nav = navigator as BadgeNavigator
    if (!nav.setAppBadge) return
    const done = count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.()
    done?.catch(() => {})
  }, [count])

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
