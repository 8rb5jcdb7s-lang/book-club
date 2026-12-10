'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { searchEmojis, type EmojiKeywords } from '@/lib/emojiSearch'
import { setReaction } from '@/lib/actions/reactions'
import {
  MORE_REACTIONS,
  QUICK_REACTIONS,
  singleEmoji,
  sortReactions,
  type ReactionSummary,
  type ReactionTarget,
} from '@/lib/reactions'

function toggled(list: ReactionSummary[], emoji: string): ReactionSummary[] {
  const existing = list.find((s) => s.emoji === emoji)
  if (existing?.mine) {
    return list
      .map((s) =>
        s.emoji === emoji
          ? { ...s, mine: false, count: s.count - 1, names: s.names.filter((n) => n !== 'You') }
          : s
      )
      .filter((s) => s.count > 0)
  }
  if (existing) {
    return list.map((s) =>
      s.emoji === emoji ? { ...s, mine: true, count: s.count + 1, names: [...s.names, 'You'] } : s
    )
  }
  return sortReactions([...list, { emoji, count: 1, mine: true, names: ['You'] }])
}

/**
 * Emoji reactions under a note or a quote. Tap one to add or take back your
 * own; the picker offers a grid of favourites and a box that searches every
 * emoji by word (or takes one straight from the emoji keyboard).
 */
export default function ReactionBar({
  target,
  reactions,
  className = '',
  children,
}: {
  target: ReactionTarget
  reactions: ReactionSummary[]
  className?: string
  /** Extra controls for the end of the row, e.g. a Reply button. */
  children?: React.ReactNode
}) {
  const [, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  // The words for every emoji, fetched the first time someone searches.
  const [keywords, setKeywords] = useState<EmojiKeywords | null>(null)
  // Only ones that can be saved as a reaction (leaves out the likes of keycap digits).
  const results =
    keywords && typed.trim()
      ? searchEmojis(keywords, typed, 60)
          .filter((e) => singleEmoji(e) === e)
          .slice(0, 40)
      : null
  const [failed, setFailed] = useState(false)
  const [shown, toggle] = useOptimistic(reactions, toggled)

  function react(emoji: string) {
    const on = !shown.find((s) => s.emoji === emoji)?.mine
    setOpen(false)
    setTyped('')
    setFailed(false)
    startTransition(async () => {
      toggle(emoji)
      const result = await setReaction(target, emoji, on)
      if (result?.error) setFailed(true)
    })
  }

  const mine = (emoji: string) => shown.some((s) => s.emoji === emoji && s.mine)

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-1.5">
        {shown.map((s) => (
          <button
            key={s.emoji}
            type="button"
            onClick={() => react(s.emoji)}
            aria-pressed={s.mine}
            aria-label={`${s.emoji} ${s.count}`}
            title={s.names.join(', ')}
            className={`reaction-pop inline-flex h-7 items-center gap-1 rounded-full border-2 px-2 text-xs font-extrabold tabular-nums transition-transform hover:-translate-y-0.5 active:scale-95 ${
              s.mine
                ? 'border-ink bg-sun text-ink'
                : 'border-stone-300 bg-white text-stone-600 hover:border-ink'
            }`}
          >
            <span className="text-sm leading-none">{s.emoji}</span>
            {s.count}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label="Add a reaction"
          title="Add a reaction"
          className={`inline-flex h-7 items-center gap-0.5 rounded-full border-2 px-2 text-xs font-extrabold ${
            open
              ? 'border-ink bg-white text-ink'
              : 'border-dashed border-stone-300 text-stone-400 hover:border-ink hover:text-ink'
          }`}
        >
          <span className={`text-sm leading-none ${open ? '' : 'grayscale'}`}>🙂</span>
          {open ? '✕' : '+'}
        </button>

        {children}
      </div>

      {open && (
        <div className="reaction-pop mt-2 w-fit max-w-full origin-top-left rounded-2xl border-2 border-ink bg-white p-2 shadow-[0_3px_0_0_var(--color-ink)]">
          <div className="grid grid-cols-8 gap-0.5">
            {(results ?? [...QUICK_REACTIONS, ...MORE_REACTIONS]).map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => react(emoji)}
                aria-label={emoji}
                aria-pressed={mine(emoji)}
                className={`flex size-8 items-center justify-center rounded-lg text-lg leading-none transition-transform hover:scale-125 active:scale-95 ${
                  mine(emoji) ? 'bg-sun' : ''
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
          {results?.length === 0 && (
            <p className="px-1 py-2 text-xs text-stone-500">No emoji matches “{typed.trim()}”.</p>
          )}
          <form
            className="mt-2 flex items-center gap-2 border-t-2 border-stone-200 pt-2"
            onSubmit={(e) => {
              e.preventDefault()
              // Enter takes the first match.
              const emoji = singleEmoji(typed) ?? results?.[0]
              if (emoji) react(emoji)
            }}
          >
            <input
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value)
                // Picking from the emoji keyboard is enough; no need to press Add.
                const emoji = singleEmoji(e.target.value)
                if (emoji) react(emoji)
                else if (!keywords) {
                  import('emojilib')
                    .then((lib) => setKeywords((lib.default ?? lib) as EmojiKeywords))
                    .catch(() => {})
                }
              }}
              placeholder="Search all emojis, e.g. heart"
              aria-label="Search all emojis"
              className="input h-9 min-w-0 flex-1 py-1"
              autoComplete="off"
            />
          </form>
        </div>
      )}

      {failed && <p className="mt-1 text-xs text-red-600">Couldn&apos;t save that. Try again.</p>}
    </div>
  )
}
