'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  removeOtherPushSubscriptions,
  removePushSubscription,
  savePushSubscription,
  sendTestPush,
  setPushMuted,
  type TestPushResult,
} from '@/lib/actions/push'
import { PUSH_KINDS, type PushKind } from '@/lib/pushKinds'

type Device =
  | 'checking'
  // Safari on an iPhone can only do this from the home-screen app.
  | 'needs-install'
  | 'unsupported'
  | 'blocked'
  | 'off'
  | 'on'

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

async function detect(): Promise<Device> {
  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (!supported) {
    return /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'needs-install' : 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  return subscription && Notification.permission === 'granted' ? 'on' : 'off'
}

/**
 * Push notifications for this device: one switch to turn them on (the phone
 * asks for permission), then a tick box for each kind of update.
 */
export default function PushSettings({
  publicKey,
  muted: initialMuted,
  deviceCount = 0,
}: {
  publicKey: string | null
  muted: string[]
  /** How many devices this member has signed up, this one included. */
  deviceCount?: number
}) {
  const [device, setDevice] = useState<Device>('checking')
  const [muted, setMuted] = useState<string[]>(initialMuted)
  const [error, setError] = useState<string | null>(null)
  const [test, setTest] = useState<TestPushResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    detect()
      .then(setDevice)
      .catch(() => setDevice('unsupported'))
  }, [])

  async function turnOn() {
    if (!publicKey) return
    setBusy(true)
    setError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setDevice(permission === 'denied' ? 'blocked' : 'off')
        return
      }
      const registration = await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(publicKey),
      })
      const result = await savePushSubscription(subscription.toJSON())
      if (result?.error) {
        await subscription.unsubscribe()
        setError(result.error)
        return
      }
      setDevice('on')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t turn notifications on.')
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    setError(null)
    setTest(null)
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) {
        await removePushSubscription(subscription.endpoint)
        await subscription.unsubscribe()
      }
      setDevice('off')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t turn notifications off.')
    } finally {
      setBusy(false)
    }
  }

  async function removeOthers() {
    setBusy(true)
    setError(null)
    setTest(null)
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager.getSubscription()
      if (!subscription) return
      const result = await removeOtherPushSubscriptions(subscription.endpoint)
      if (result?.error) setError(result.error)
    } finally {
      setBusy(false)
    }
  }

  function toggleKind(kind: PushKind, wanted: boolean) {
    const previous = muted
    const next = wanted ? muted.filter((k) => k !== kind) : [...muted, kind]
    setMuted(next)
    startTransition(async () => {
      const result = await setPushMuted(next)
      setError(result?.error ?? null)
      if (result?.error) setMuted(previous)
    })
  }

  const live = device === 'on'

  return (
    <div className="space-y-4">
      {!publicKey && (
        <p className="panel px-4 py-3 text-sm leading-snug text-stone-700">
          Notifications aren’t switched on for the site yet. You can already choose which ones
          you’ll want.
        </p>
      )}
      {publicKey && (
        <div className="space-y-3">
          {device === 'checking' && <p className="text-sm text-stone-400">Checking this device…</p>}

          {device === 'needs-install' && (
            <p className="panel px-4 py-3 text-sm leading-snug text-stone-700">
              <span className="font-extrabold text-ink">
                Add Book Club to your Home Screen first.
              </span>{' '}
              In Safari tap the Share button, then “Add to Home Screen”. Open the app from there and
              come back to this page to turn notifications on.
            </p>
          )}

          {device === 'unsupported' && (
            <p className="text-sm text-stone-500">This browser can’t show notifications.</p>
          )}

          {device === 'blocked' && (
            <p className="panel px-4 py-3 text-sm leading-snug text-stone-700">
              <span className="font-extrabold text-ink">
                Notifications are blocked on this device.
              </span>{' '}
              Allow them in Settings → Notifications → Book Club, then come back here.
            </p>
          )}

          {device === 'off' && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy} onClick={turnOn} className="btn btn-primary">
                {busy ? 'Turning on…' : 'Turn on notifications'}
              </button>
              <p className="text-sm text-stone-500">Your phone will ask you to allow them.</p>
            </div>
          )}

          {device === 'on' && (
            <>
              <p className="text-sm font-bold text-emerald-700">
                Notifications are on for this device ✓
              </p>
              {deviceCount > 1 && (
                <p className="panel px-4 py-3 text-sm leading-snug text-stone-700">
                  You have {deviceCount} devices signed up. If you only use this one (for example,
                  you removed the app and added it again), clear out the rest.{' '}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={removeOthers}
                    className="font-extrabold text-ink underline"
                  >
                    Keep only this device
                  </button>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isPending || busy}
                  onClick={() => startTransition(async () => setTest(await sendTestPush()))}
                  className="btn btn-secondary btn-sm"
                >
                  Send me a test notification
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={turnOff}
                  className="text-sm font-bold text-stone-500 underline hover:text-ink"
                >
                  Turn off on this device
                </button>
              </div>
              {test && (
                <p
                  role="status"
                  className={`text-sm ${test.ok ? 'font-medium text-emerald-700' : 'text-red-600'}`}
                >
                  {test.message}
                </p>
              )}
            </>
          )}
        </div>
      )}

      <div>
        <p className="eyebrow">What to notify you about</p>
        <p className="mb-2 text-sm text-stone-500">
          {live
            ? 'These apply to every device you’ve turned notifications on for.'
            : 'Your choices are saved now and apply once notifications are on.'}
        </p>
        <ul className="space-y-2">
          {(Object.keys(PUSH_KINDS) as PushKind[]).map((kind) => (
            <li key={kind}>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={!muted.includes(kind)}
                  disabled={isPending}
                  onChange={(e) => toggleKind(kind, e.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-stone-900"
                />
                <span>
                  <span className="block text-sm font-medium text-stone-900">
                    {PUSH_KINDS[kind].label}
                  </span>
                  <span className="block text-sm text-stone-500">{PUSH_KINDS[kind].hint}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
