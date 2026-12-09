// Small confirmation messages ("Rating saved") that pop up briefly. Any
// client component can call toast(); the Toaster in the layout shows them.

export type ToastKind = 'ok' | 'error'
export type ToastDetail = { message: string; kind: ToastKind }

export const TOAST_EVENT = 'bookclub-toast'

export function toast(message: string, kind: ToastKind = 'ok') {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ToastDetail>(TOAST_EVENT, { detail: { message, kind } }))
}
