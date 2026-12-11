'use client'

import { useActionState, useState, useTransition } from 'react'
import {
  inviteMember,
  setMemberHidden,
  setPickRotation,
  type InviteState,
} from '@/lib/actions/admin'

export type AdminMember = {
  id: string
  name: string
  email: string
  inRotation: boolean
  /** Invited but hasn't been through the welcome page yet. */
  pending: boolean
  /** Removed by the admin; everything of theirs is hidden until shown again. */
  hidden: boolean
  isAdmin: boolean
}

function MemberRow({ member }: { member: AdminMember }) {
  const [inClub, setInClub] = useState(!member.hidden)
  const [inRotation, setInRotation] = useState(member.inRotation)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const changeClub = (next: boolean) => {
    if (
      !next &&
      !window.confirm(
        `Remove ${member.name}? Their profile, books, ratings and notes are hidden from everyone and they can't sign in. Tick the box again to bring it all back.`
      )
    ) {
      return
    }
    setInClub(next)
    startTransition(async () => {
      const result = await setMemberHidden(member.id, !next)
      setError(result?.error ?? null)
      if (result?.error && !result.error.startsWith('Saved')) setInClub(!next)
    })
  }

  const changeRotation = (next: boolean) => {
    setInRotation(next)
    startTransition(async () => {
      const result = await setPickRotation(member.id, next)
      setError(result?.error ?? null)
      if (result?.error) setInRotation(!next)
    })
  }

  const box = 'flex cursor-pointer items-center gap-1.5 text-sm font-bold text-stone-600'
  return (
    <li className="py-2">
      <div className="flex items-center justify-between gap-3">
        <span className={`min-w-0 ${inClub ? '' : 'opacity-50'}`}>
          <span className="block truncate font-bold text-ink">
            {member.name}
            {!inClub ? (
              <span className="chip ml-2 bg-stone-200 align-middle">Removed</span>
            ) : (
              member.pending && <span className="chip ml-2 bg-stone-200 align-middle">Invited</span>
            )}
          </span>
          <span className="block truncate text-sm text-stone-500">{member.email}</span>
        </span>
        <span className="flex shrink-0 flex-col items-start gap-1 sm:flex-row sm:gap-4">
          {!member.isAdmin && (
            <label className={box}>
              <input
                type="checkbox"
                checked={inClub}
                disabled={isPending}
                onChange={(e) => changeClub(e.target.checked)}
                className="h-4 w-4 accent-stone-900"
              />
              In club
            </label>
          )}
          <label className={`${box} ${inClub ? '' : 'opacity-50'}`}>
            <input
              type="checkbox"
              checked={inClub && inRotation}
              disabled={isPending || !inClub}
              onChange={(e) => changeRotation(e.target.checked)}
              className="h-4 w-4 accent-stone-900"
            />
            Rotation
          </label>
        </span>
      </div>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </li>
  )
}

function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <input
        readOnly
        value={link}
        aria-label="Invite link"
        onFocus={(e) => e.target.select()}
        className="input min-w-0 flex-1"
      />
      <button
        type="button"
        className="btn btn-sm btn-secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
      >
        {copied ? 'Copied ✓' : 'Copy'}
      </button>
    </div>
  )
}

export default function MembersAdmin({ members }: { members: AdminMember[] }) {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(
    inviteMember,
    undefined
  )

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-stone-100">
        {members.map((member) => (
          <MemberRow key={member.id} member={member} />
        ))}
      </ul>

      <form action={formAction} className="space-y-2">
        <label htmlFor="invite-email" className="label">
          Invite by email
        </label>
        <div className="flex gap-2">
          <input
            id="invite-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            placeholder="name@example.com"
            className="input min-w-0 flex-1"
          />
          <button type="submit" disabled={pending} className="btn btn-primary">
            {pending ? 'Inviting…' : 'Invite'}
          </button>
        </div>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        {state?.link && (
          <div className="panel space-y-2 px-4 py-3">
            {!state.error && (
              <p className="text-sm text-stone-600">
                Send this to <span className="font-bold text-ink">{state.email}</span>
              </p>
            )}
            <CopyLink link={state.link} />
          </div>
        )}
      </form>
    </div>
  )
}
