'use client'

import { useActionState, useState } from 'react'
import { finishWelcome, saveEssentials, type ProfileFormState } from '@/lib/actions/profile'

function Required() {
  return <span className="ml-1.5 text-xs font-bold text-rose-600">Required</span>
}

/** Step one: the name and password every member needs, behind one button. */
export function EssentialsForm({ displayName }: { displayName: string }) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    saveEssentials,
    undefined
  )
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const short = password.length > 0 && password.length < 8
  const mismatch = confirm.length > 0 && confirm !== password

  return (
    <form action={formAction} className="space-y-5">
      <div>
        <label htmlFor="display_name" className="label">
          Your name
          <Required />
        </label>
        <input
          id="display_name"
          name="display_name"
          defaultValue={displayName}
          maxLength={40}
          required
          autoComplete="name"
          className="input max-w-xs"
        />
        <p className="hint">What the club sees next to your ratings.</p>
      </div>

      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="label">
            Choose a password
            <Required />
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="password-hint"
            className="input"
          />
          <p id="password-hint" className={`hint ${short ? 'font-bold text-rose-600' : ''}`}>
            {password.length >= 8 ? 'Long enough ✓' : 'At least 8 characters.'}
          </p>
        </div>
        <div>
          <label htmlFor="confirm" className="label">
            Type it again
            <Required />
          </label>
          <input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-describedby="confirm-hint"
            className="input"
          />
          <p id="confirm-hint" className={`hint ${mismatch ? 'font-bold text-rose-600' : ''}`}>
            {mismatch
              ? "Doesn't match yet."
              : confirm.length >= 8 && confirm === password
                ? 'Matches ✓'
                : ' '}
          </p>
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? 'Saving…' : 'Save and continue'}
      </button>
    </form>
  )
}

/** Step two's ending: the optional line about them, and where to go next. */
export function FinishForm({ bio }: { bio: string }) {
  const [length, setLength] = useState(bio.length)

  return (
    <form action={finishWelcome} className="space-y-5">
      <div>
        <label htmlFor="bio" className="label">
          A line about you as a reader
          <span className="ml-1.5 text-xs font-bold text-stone-400">Optional</span>
        </label>
        <textarea
          id="bio"
          name="bio"
          defaultValue={bio}
          maxLength={160}
          rows={2}
          onChange={(e) => setLength(e.target.value.length)}
          placeholder="Reads the last page first, etc."
          className="input resize-none"
        />
        <p className="hint">{160 - length} characters left. Saved when you finish.</p>
      </div>

      <div className="space-y-2 border-t-2 border-stone-200 pt-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="btn btn-primary">
            Finish and go to the club
          </button>
          <button type="submit" name="then" value="goodreads" className="btn btn-secondary">
            Finish and bring in my Goodreads books
          </button>
        </div>
        <p className="hint">
          Everything on this step can be left empty and changed later from your profile.
        </p>
      </div>
    </form>
  )
}
