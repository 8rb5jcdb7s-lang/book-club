'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'

const DISMISSED_KEY = 'bookclub-install-tip-dismissed'
const PUSH_DISMISSED_KEY = 'bookclub-push-tip-dismissed'
// Coming back after this long, the page is probably out of date.
const STALE_MS = 30_000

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
      <div
        role="status"
        className="fixed inset-x-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_4px_0_0_var(--color-ink)]"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}
      >
        <p className="min-w-0 flex-1 text-sm leading-snug text-stone-700">
          <span className="font-extrabold text-ink">Get club updates on your lock screen.</span> New
          books, finishes and deadlines.
        </p>
        <Link href="/profile?tab=settings" onClick={dismiss} className="btn btn-primary btn-sm shrink-0">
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
    )
  }

  if (!showTip) return null

  return (
    <div
      role="status"
      className="fixed inset-x-3 z-40 mx-auto flex max-w-md items-start gap-3 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_4px_0_0_var(--color-ink)]"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-xl" />
      <p className="min-w-0 flex-1 text-sm leading-snug text-stone-700">
        <span className="font-extrabold text-ink">Put Book Club on your Home Screen.</span> Tap the
        Share button, then “Add to Home Screen”.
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
  )
}
