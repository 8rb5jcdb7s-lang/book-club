'use client'

import { useState, useTransition } from 'react'
import { logFinishOn, unmarkFinished } from '@/lib/actions/finishes'
import { formatDate } from '@/lib/dates'

/**
 * On a book that's already on the shelf: lets a member record the day they
 * finished it (the club may have moved on before they got there), or undo it.
 */
export default function FinishLogger({
  bookId,
  finishedOn,
  today,
  earliest,
}: {
  bookId: string
  /** 'YYYY-MM-DD' the signed-in member finished, if they've logged it. */
  finishedOn: string | null
  today: string
  /** The day the club started the book; a finish can't be before it. */
  earliest: string | null
}) {
  const [date, setDate] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (finishedOn) {
    return (
      <div className="panel mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm text-stone-700">
        <span>
          <span className="font-bold text-ink">✓ You finished</span> on {formatDate(finishedOn)}
        </span>
        <button
          type="button"
          disabled={isPending}
          onClick={() => startTransition(() => unmarkFinished(bookId))}
          className="btn btn-ghost btn-sm ml-auto"
        >
          {isPending ? 'Updating…' : 'Undo'}
        </button>
      </div>
    )
  }

  return (
    <div className="panel mb-3 px-3 py-2.5 text-sm text-stone-700">
      <p>Finished it after the club moved on? Log the day so it counts in the stats.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={date}
          min={earliest ?? undefined}
          max={today}
          onChange={(e) => setDate(e.target.value)}
          aria-label="The day you finished"
          className="input w-auto py-1.5"
        />
        <button
          type="button"
          disabled={isPending || !date}
          onClick={() =>
            startTransition(async () => {
              const result = await logFinishOn(bookId, date)
              setError(result?.error ?? null)
            })
          }
          className="btn btn-primary btn-sm"
        >
          {isPending ? 'Saving…' : 'I finished it'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
