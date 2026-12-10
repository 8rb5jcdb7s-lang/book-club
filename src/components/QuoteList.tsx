'use client'

import { useActionState, useState } from 'react'
import { confirmDialog } from '@/lib/confirm'
import { addQuote, deleteQuote, type QuoteFormState } from '@/lib/actions/quotes'
import Responses from '@/components/Responses'
import type { ReactionSummary, Reply } from '@/lib/reactions'
import type { Quote } from '@/lib/types'

type Row = Quote & { profile?: { display_name: string } | null }

export default function QuoteList({
  bookId,
  quotes,
  currentUserId,
  reactions = null,
  replies = null,
}: {
  bookId: string
  quotes: Row[]
  currentUserId: string
  /** Reactions by quote id; null until the reactions table exists. */
  reactions?: Record<string, ReactionSummary[]> | null
  /** Replies by quote id; null until the comments table exists. */
  replies?: Record<string, Reply[]> | null
}) {
  const [state, formAction, pending] = useActionState<QuoteFormState, FormData>(addQuote, undefined)
  const [open, setOpen] = useState(false)

  return (
    <div className="space-y-4">
      {quotes.length === 0 ? (
        <p className="empty-state">No quotes saved yet. Add a line that stuck with you.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {quotes.map((q) => (
            <li key={q.id} className="card bg-amber-50 p-4">
              <blockquote className="font-serif leading-relaxed text-stone-800 italic">
                “{q.quote_text}”
              </blockquote>
              <div className="mt-2 flex items-center justify-between text-xs text-stone-500">
                <span>
                  Saved by {q.profile?.display_name ?? 'Unknown'}
                  {q.page_number ? ` · p. ${q.page_number}` : ''}
                </span>
                {q.user_id === currentUserId && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDialog('Delete this quote?', {
                        confirmLabel: 'Delete',
                        danger: true,
                      })
                      if (ok) await deleteQuote(q.id)
                    }}
                    className="font-medium hover:text-red-600"
                  >
                    Delete
                  </button>
                )}
              </div>
              <Responses
                target={{ quoteId: q.id }}
                reactions={reactions && (reactions[q.id] ?? [])}
                replies={replies && (replies[q.id] ?? [])}
                currentUserId={currentUserId}
                className="mt-3"
              />
            </li>
          ))}
        </ul>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true)
            requestAnimationFrame(() => document.getElementById('quote_text')?.focus())
          }}
          className="btn btn-secondary btn-sm"
        >
          + Add a quote
        </button>
      )}
      <form action={formAction} hidden={!open} className="card relative space-y-3 p-4">
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute top-2 right-3 text-xl leading-none font-bold text-stone-400 hover:text-ink"
        >
          ×
        </button>
        <input type="hidden" name="book_id" value={bookId} />
        <label htmlFor="quote_text" className="label">
          Add a favorite quote
        </label>
        <textarea
          id="quote_text"
          name="quote_text"
          rows={2}
          required
          placeholder="Type the quote here…"
          className="input"
        />
        <div className="flex items-center gap-2">
          <input
            name="page_number"
            type="number"
            inputMode="numeric"
            min="1"
            placeholder="Page #"
            aria-label="Page number"
            className="input w-24"
          />
          <button type="submit" disabled={pending} className="btn btn-primary">
            {pending ? 'Adding…' : 'Add quote'}
          </button>
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        </div>
      </form>
    </div>
  )
}
