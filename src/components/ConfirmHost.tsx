'use client'

import { useEffect, useRef, useState } from 'react'
import { CONFIRM_EVENT, type ConfirmRequest } from '@/lib/confirm'

/** Shows confirmDialog() questions as a small card over the page. */
export default function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const onAsk = (event: Event) => setRequest((event as CustomEvent<ConfirmRequest>).detail)
    window.addEventListener(CONFIRM_EVENT, onAsk)
    return () => window.removeEventListener(CONFIRM_EVENT, onAsk)
  }, [])

  useEffect(() => {
    if (request && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [request])

  const answer = (ok: boolean) => {
    request?.resolve(ok)
    dialog.current?.close()
    setRequest(null)
  }

  return (
    <dialog
      ref={dialog}
      // Esc or a tap outside the card counts as "no".
      onCancel={(e) => {
        e.preventDefault()
        answer(false)
      }}
      onClick={(e) => {
        if (e.target === dialog.current) answer(false)
      }}
      className="confirm-dialog m-auto w-[min(92vw,24rem)] rounded-3xl border-2 border-ink bg-white p-0 text-ink shadow-[0_6px_0_0_var(--color-ink)] backdrop:bg-ink/40"
    >
      {request && (
        <div className="space-y-5 p-6">
          <p className="font-serif text-lg leading-snug font-semibold">{request.message}</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => answer(false)} className="btn btn-secondary">
              Cancel
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => answer(true)}
              className={`btn ${request.danger ? 'btn-danger' : 'btn-primary'}`}
            >
              {request.confirmLabel ?? 'Yes'}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
