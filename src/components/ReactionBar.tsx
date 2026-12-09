'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { setReaction } from '@/lib/actions/reactions'
import { REACTIONS, type ReactionKey, type ReactionSummary, type ReactionTarget } from '@/lib/reactions'

function toggled(list: ReactionSummary[], key: ReactionKey): ReactionSummary[] {
  const existing = list.find((s) => s.key === key)
  if (existing?.mine) {
    return list
      .map((s) =>
        s.key === key
          ? { ...s, mine: false, count: s.count - 1, names: s.names.filter((n) => n !== 'You') }
          : s
      )
      .filter((s) => s.count > 0)
  }
  if (existing) {
    return list.map((s) =>
      s.key === key ? { ...s, mine: true, count: s.count + 1, names: [...s.names, 'You'] } : s
    )
  }
  const added = [...list, { key, count: 1, mine: true, names: ['You'] }]
  return REACTIONS.flatMap((r) => added.filter((s) => s.key === r.key))
}

/** Emoji reactions under a note or a quote: tap one to add or take back your own. */
export default function ReactionBar({
  target,
  reactions,
  className = '',
}: {
  target: ReactionTarget
  reactions: ReactionSummary[]
  className?: string
}) {
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const [shown, toggle] = useOptimistic(reactions, toggled)

  function react(key: ReactionKey) {
    const on = !shown.find((s) => s.key === key)?.mine
    setOpen(false)
    setFailed(false)
    startTransition(async () => {
      toggle(key)
      const result = await setReaction(target, key, on)
      if (result?.error) setFailed(true)
    })
  }

  const unused = REACTIONS.filter((r) => !shown.some((s) => s.key === r.key))

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {shown.map((s) => {
        const reaction = REACTIONS.find((r) => r.key === s.key)!
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => react(s.key)}
            aria-pressed={s.mine}
            aria-label={`${reaction.label}: ${s.count}`}
            title={s.names.join(', ')}
            className={`reaction-pop inline-flex h-7 items-center gap-1 rounded-full border-2 px-2 text-xs font-extrabold tabular-nums transition-transform hover:-translate-y-0.5 active:scale-95 ${
              s.mine ? 'border-ink bg-sun text-ink' : 'border-stone-300 bg-white text-stone-600 hover:border-ink'
            }`}
          >
            <span className="text-sm leading-none">{reaction.emoji}</span>
            {s.count}
          </button>
        )
      })}

      {unused.length > 0 &&
        (open ? (
          <span className="reaction-pop inline-flex h-7 items-center gap-0.5 rounded-full border-2 border-ink bg-white px-1.5">
            {unused.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => react(r.key)}
                aria-label={r.label}
                title={r.label}
                className="rounded-full px-1 text-base leading-none transition-transform hover:scale-125 active:scale-95"
              >
                {r.emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="px-1 text-xs font-extrabold text-stone-400 hover:text-ink"
            >
              ✕
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Add a reaction"
            title="Add a reaction"
            className="inline-flex h-7 items-center gap-0.5 rounded-full border-2 border-dashed border-stone-300 px-2 text-xs font-extrabold text-stone-400 hover:border-ink hover:text-ink"
          >
            <span className="text-sm leading-none grayscale">🙂</span>+
          </button>
        ))}

      {failed && <span className="text-xs text-red-600">Couldn&apos;t save that. Try again.</span>}
    </div>
  )
}
