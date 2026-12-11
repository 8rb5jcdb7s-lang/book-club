'use client'

import { useActionState, useState, useTransition } from 'react'
import { inviteMember, setPickRotation, type InviteState } from '@/lib/actions/admin'

export type AdminMember = {
  id: string
  name: string
  email: string
  inRotation: boolean
  /** Invited but hasn't been through the welcome page yet. */
  pending: boolean
}

function RotationBox({ member }: { member: AdminMember }) {
  const [on, setOn] = useState(member.inRotation)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-bold text-stone-600">
      {error && <span className="font-normal text-red-600">{error}</span>}
      <input
        type="checkbox"
        checked={on}
        disabled={isPending}
        onChange={(e) => {
          const next = e.target.checked
          setOn(next)
          startTransition(async () => {
            const result = await setPickRotation(member.id, next)
            setError(result?.error ?? null)
            if (result?.error) setOn(!next)
          })
        }}
        className="h-4 w-4 accent-stone-900"
      />
      Rotation
    </label>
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
          <li key={member.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block truncate font-bold text-ink">
                {member.name}
                {member.pending && (
                  <span className="chip ml-2 bg-stone-200 align-middle">Invited</span>
                )}
              </span>
              <span className="block truncate text-sm text-stone-500">{member.email}</span>
            </span>
            <RotationBox member={member} />
          </li>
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
