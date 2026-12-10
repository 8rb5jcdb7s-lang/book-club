'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import BookSearch from '@/components/BookSearch'
import { rematchPersonalBook } from '@/lib/actions/personals'
import type { BookMatch } from '@/lib/bookApi'
import { toast } from '@/lib/toast'

/**
 * On a personal book's own page, for its owner: swap it for the right book
 * from our search. Shown prominently when the import couldn't place it.
 */
export default function PersonalRematch({
  id,
  title,
  needsMatch,
}: {
  id: string
  title: string
  needsMatch: boolean
}) {
  const router = useRouter()
  const [search, setSearch] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function pick(match: BookMatch) {
    setError(null)
    startTransition(async () => {
      const result = await rematchPersonalBook(id, match)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast(`Matched to “${match.title}”`)
      setSearch(null)
      router.refresh()
    })
  }

  if (search === null) {
    return needsMatch ? (
      <button
        type="button"
        onClick={() => setSearch(title)}
        className="panel block w-full bg-amber-50 p-3 text-left text-sm"
      >
        <span className="font-extrabold text-ink">We couldn’t place this one.</span>{' '}
        <span className="font-bold text-accent">Fix match →</span>
        <span className="block text-xs text-stone-500">
          Find it in our search to fill in the cover, synopsis and details. Your rating, date and
          note stay.
        </span>
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setSearch(title)}
        className="text-xs font-bold text-accent hover:underline"
      >
        Wrong book or cover? Find it in our search
      </button>
    )
  }

  return (
    <div className="card relative z-20 p-4">
      <button
        type="button"
        onClick={() => setSearch(null)}
        aria-label="Close"
        className="absolute top-2 right-3 text-xl leading-none font-bold text-stone-400 hover:text-ink"
      >
        ×
      </button>
      <label htmlFor="page-rematch" className="label">
        Pick the right book
      </label>
      <BookSearch
        id="page-rematch"
        value={search}
        onChange={setSearch}
        onPick={pick}
        onUseTyped={() => setSearch(null)}
        typedLabel={() => 'None of these: leave it as it is'}
        busy={isPending}
        placeholder="Title, and the author to narrow it down"
      />
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      ) : (
        <p className="hint">Your rating, date and note are kept.</p>
      )}
    </div>
  )
}
