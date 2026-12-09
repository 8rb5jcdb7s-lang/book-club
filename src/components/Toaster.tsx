'use client'

import { useEffect, useState } from 'react'
import { TOAST_EVENT, type ToastDetail } from '@/lib/toast'

type Shown = ToastDetail & { id: number }

const SHOW_MS = 2600

/** Shows toast() messages one at a time, just above the phone's tab bar. */
export default function Toaster() {
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<ToastDetail>).detail
      clearTimeout(timer)
      setShown({ ...detail, id: Date.now() })
      timer = setTimeout(() => setShown(null), detail.kind === 'error' ? SHOW_MS * 2 : SHOW_MS)
    }
    window.addEventListener(TOAST_EVENT, onToast)
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast)
      clearTimeout(timer)
    }
  }, [])

  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + var(--tabbar-h) + 1rem)' }}
    >
      {shown && (
        <p
          key={shown.id}
          className={`toast-in pointer-events-auto max-w-sm rounded-full border-2 border-ink px-4 py-2 text-sm font-extrabold shadow-[0_3px_0_0_var(--color-ink)] ${
            shown.kind === 'error' ? 'bg-red-500 text-white' : 'bg-emerald-200 text-ink'
          }`}
        >
          {shown.kind === 'ok' && <span aria-hidden="true">✓ </span>}
          {shown.message}
        </p>
      )}
    </div>
  )
}
