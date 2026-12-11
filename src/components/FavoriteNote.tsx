'use client'

import { useState, useTransition } from 'react'
import { saveFavoriteNote } from '@/lib/actions/favorites'
import { FAVORITE_NOTE_MAX } from '@/lib/favorites'

/** The few words on why a favourite is a favourite; saves on its own button. */
export default function FavoriteNote({
  favoriteId,
  note,
  rows = 3,
}: {
  favoriteId: string
  note: string | null
  rows?: number
}) {
  const [saved, setSaved] = useState(note ?? '')
  const [text, setText] = useState(note ?? '')
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const dirty = text.trim() !== saved.trim()

  return (
    <div className="space-y-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={rows}
        maxLength={FAVORITE_NOTE_MAX}
        aria-label="Why you loved it"
        placeholder="Why you loved it"
        className="input w-full"
      />
      <div className="flex items-center gap-3">
        {dirty && (
          <button
            type="button"
            disabled={isPending}
            className="btn btn-sm btn-primary"
            onClick={() =>
              startTransition(async () => {
                const result = await saveFavoriteNote(favoriteId, text)
                setError(result?.error ?? null)
                if (!result?.error) setSaved(text)
              })
            }
          >
            {isPending ? 'Saving…' : 'Save'}
          </button>
        )}
        {!dirty && saved.trim() && <span className="text-sm text-emerald-700">Saved ✓</span>}
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </div>
  )
}
