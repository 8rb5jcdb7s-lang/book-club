'use client'

import { useCallback, useSyncExternalStore } from 'react'

const CHANGED = 'session-value-changed'

/**
 * A small piece of page state that survives leaving the page and coming
 * back within the same tab (how a list was sorted, whether it was expanded),
 * so opening a book and returning lands where you were.
 */
export function useSessionValue(key: string, fallback: string): [string, (value: string) => void] {
  const subscribe = useCallback((notify: () => void) => {
    window.addEventListener(CHANGED, notify)
    return () => window.removeEventListener(CHANGED, notify)
  }, [])
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.sessionStorage.getItem(key) ?? fallback
      } catch {
        return fallback
      }
    },
    () => fallback
  )
  const set = useCallback(
    (next: string) => {
      try {
        window.sessionStorage.setItem(key, next)
      } catch {
        // Private browsing: it just won't be remembered.
      }
      window.dispatchEvent(new Event(CHANGED))
    },
    [key]
  )
  return [value, set]
}
