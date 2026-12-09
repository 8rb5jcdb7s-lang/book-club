// "Are you sure?" in the site's own style rather than the browser's grey box.
// Any client component can await confirmDialog(); the ConfirmHost in the
// layout shows it.

export type ConfirmOptions = {
  /** The button that goes ahead, e.g. "Delete". */
  confirmLabel?: string
  /** Colours the go-ahead button red, for things that can't be undone. */
  danger?: boolean
}

export type ConfirmRequest = ConfirmOptions & {
  message: string
  resolve: (ok: boolean) => void
}

export const CONFIRM_EVENT = 'bookclub-confirm'

export function confirmDialog(message: string, options: ConfirmOptions = {}): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent<ConfirmRequest>(CONFIRM_EVENT, { detail: { message, ...options, resolve } })
    )
  })
}
