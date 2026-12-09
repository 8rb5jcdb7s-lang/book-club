'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

const DISMISSED_KEY = 'bookclub-install-tip-dismissed'
const PUSH_DISMISSED_KEY = 'bookclub-push-tip-dismissed'
// Coming back after this long, the page is probably out of date.
const STALE_MS = 30_000
// How far (in px of finger travel) to pull before letting go refreshes.
const PULL_TRIGGER = 130
const PULL_MAX = 190

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

/**
 * Phone niceties. The home-screen app has no reload button, so the page
 * refreshes itself when you come back to it; and on an iPhone in Safari it
 * offers, once, to be added to the home screen. Once it is on the home
 * screen it offers, once, to turn notifications on (the phone only lets a
 * member do that themselves, with a tap).
 */
export default function AppShell({ pushReady = false }: { pushReady?: boolean }) {
  const router = useRouter()
  const pathname = usePathname()
  const [showTip, setShowTip] = useState(false)
  const [showPushTip, setShowPushTip] = useState(false)
  const [offline, setOffline] = useState(false)
  // Pull to refresh: how far the finger has pulled, and whether it's reloading.
  const [pull, setPull] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const pullRef = useRef(0)

  // The service worker keeps opened pages for when there's no signal, and
  // shows notifications. It never serves a saved page while online.
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }
    const update = () => setOffline(!navigator.onLine)
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  // The home-screen app has no reload button, so pulling down from the top
  // of a page reloads it, like any other app.
  useEffect(() => {
    // Safari already has its own; only the home-screen app needs this.
    if (!isStandalone()) return
    let startY: number | null = null
    const onStart = (e: TouchEvent) => {
      startY = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null
    }
    const onMove = (e: TouchEvent) => {
      if (startY === null) return
      const distance = e.touches[0].clientY - startY
      if (distance <= 0 || window.scrollY > 0) {
        if (pullRef.current !== 0) setPull((pullRef.current = 0))
        return
      }
      setPull((pullRef.current = Math.min(distance, PULL_MAX)))
    }
    const onEnd = () => {
      if (pullRef.current >= PULL_TRIGGER) {
        setRefreshing(true)
        router.refresh()
        setTimeout(() => setRefreshing(false), 900)
      }
      startY = null
      setPull((pullRef.current = 0))
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [router])

  const ready = pull >= PULL_TRIGGER
  const chrome = (
    <>
      {(pull > 12 || refreshing) && (
        <div
          aria-hidden={!refreshing}
          role={refreshing ? 'status' : undefined}
          className="pointer-events-none fixed inset-x-0 z-40 flex justify-center"
          style={{
            top: 'calc(env(safe-area-inset-top) + 4.25rem)',
            transform: `translateY(${refreshing ? 0 : Math.min(pull / 3, 44) - 44}px)`,
            opacity: refreshing ? 1 : Math.min(pull / PULL_TRIGGER, 1),
          }}
        >
          <span
            className={`flex size-9 items-center justify-center rounded-full border-2 border-ink shadow-[0_3px_0_0_var(--color-ink)] ${
              ready || refreshing ? 'bg-sun' : 'bg-white'
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              className={`size-5 ${refreshing ? 'animate-spin' : ''}`}
              style={refreshing ? undefined : { transform: `rotate(${pull * 2}deg)` }}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M20 12a8 8 0 1 1-2.300-5.600M20 4v4.500h-4.500" />
            </svg>
          </span>
          {refreshing && <span className="sr-only">Refreshing</span>}
        </div>
      )}
      {offline && (
        <p
          role="status"
          className="fixed inset-x-0 z-40 mx-auto w-fit max-w-[90%] rounded-full border-2 border-ink bg-stone-800 px-4 py-1.5 text-center text-xs font-extrabold text-white"
          style={{ top: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
        >
          You’re offline. Showing what was last loaded.
        </p>
      )}
    </>
  )

  useEffect(() => {
    let hiddenAt = 0
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt && Date.now() - hiddenAt > STALE_MS) router.refresh()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [router])

  useEffect(() => {
    if (isIosSafari() && !isStandalone() && !localStorage.getItem(DISMISSED_KEY)) {
      // Decided after mount: the server can't know what device this is.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setShowTip(true)
    }
    if (
      pushReady &&
      isStandalone() &&
      'Notification' in window &&
      'PushManager' in window &&
      Notification.permission === 'default' &&
      !localStorage.getItem(PUSH_DISMISSED_KEY)
    ) {
      setShowPushTip(true)
    }
  }, [pushReady])

  if (showPushTip && pathname !== '/profile' && pathname !== '/login') {
    const dismiss = () => {
      localStorage.setItem(PUSH_DISMISSED_KEY, '1')
      setShowPushTip(false)
    }
    return (
      <>
        {chrome}
        <div
          role="status"
          className="fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_4px_0_0_var(--color-ink)]"
          style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--tabbar-h) + 0.75rem)' }}
        >
          <p className="min-w-0 flex-1 text-sm leading-snug text-stone-700">
            <span className="font-extrabold text-ink">Get club updates on your lock screen.</span>{' '}
            New books, finishes and deadlines.
          </p>
          <Link
            href="/profile?tab=settings"
            onClick={dismiss}
            className="btn btn-primary btn-sm shrink-0"
          >
            Turn on
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="-m-1 shrink-0 p-2 text-sm font-extrabold text-stone-400 hover:text-ink"
          >
            ✕
          </button>
        </div>
      </>
    )
  }

  if (!showTip) return chrome

  return (
    <>
      {chrome}
      <div
        role="status"
        className="fixed inset-x-3 z-40 mx-auto flex max-w-md items-start gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_4px_0_0_var(--color-ink)]"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--tabbar-h) + 0.75rem)' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={40}
          height={40}
          className="size-10 shrink-0 rounded-xl"
        />
        <p className="min-w-0 flex-1 text-sm leading-snug text-stone-700">
          <span className="font-extrabold text-ink">Put Book Club on your Home Screen.</span> Tap
          the Share button, then “Add to Home Screen”.
        </p>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(DISMISSED_KEY, '1')
            setShowTip(false)
          }}
          aria-label="Dismiss"
          className="-m-1 shrink-0 p-2 text-sm font-extrabold text-stone-400 hover:text-ink"
        >
          ✕
        </button>
      </div>
    </>
  )
}
