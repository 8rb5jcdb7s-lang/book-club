'use client'

import { useActionState } from 'react'
import { join, type LoginState } from '@/app/login/actions'
import Steps, { JOIN_STEPS } from '@/components/Steps'

export default function JoinForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(join, undefined)

  if (state?.message) {
    return (
      <div className="space-y-5">
        <Steps steps={JOIN_STEPS} current={1} />
        <div role="status" className="space-y-3 border-t-2 border-stone-200 pt-5 text-center">
          <p className="text-4xl" aria-hidden>
            📬
          </p>
          <p className="font-serif text-xl font-semibold text-ink">Now check your inbox</p>
          <p className="text-sm text-stone-600">
            We sent a link to <strong className="text-ink">{state.email}</strong>. Open it on this
            device and it brings you straight back here to finish.
          </p>
          <p className="hint">
            You can close this page. Nothing after a minute or two? Look in spam, or{' '}
            <a href="/join" className="underline">
              send it again
            </a>
            .
          </p>
        </div>
      </div>
    )
  }

  return (
    <form action={formAction} className="space-y-4">
      <Steps steps={JOIN_STEPS} current={0} />
      <div className="border-t-2 border-stone-200 pt-4">
        <label htmlFor="email" className="label">
          Your email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={state?.email ?? ''}
          required
          className="input"
        />
        <p className="hint mt-1">The one your invitation was sent for.</p>
      </div>

      {state?.error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? 'Sending…' : 'Email me the link'}
      </button>
    </form>
  )
}
