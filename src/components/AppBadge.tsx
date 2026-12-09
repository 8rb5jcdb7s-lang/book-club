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
  return null
}
