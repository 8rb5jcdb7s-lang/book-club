'use client'

import { useActionState } from 'react'
import { join, type LoginState } from '@/app/login/actions'

export default function JoinForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(join, undefined)

  if (state?.message) {
    return (
      <div role="status" className="space-y-3 text-center">
        <p className="text-4xl" aria-hidden>
          📬
        </p>
        <p className="font-serif text-xl font-semibold text-ink">Check your inbox</p>
        <p className="text-sm text-stone-600">{state.message}</p>
        <p className="hint">Nothing after a minute or two? Look in spam, or try again.</p>
      </div>
    )
  }

  return (
    <form action={formAction} className="space-y-4">
      <div>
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
        {pending ? 'Sending…' : 'Get started'}
      </button>
    </form>
  )
}
