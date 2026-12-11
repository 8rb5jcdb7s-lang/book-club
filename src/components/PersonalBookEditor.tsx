'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import BookCover from '@/components/BookCover'
import BookSearch from '@/components/BookSearch'
import CoverPicker from '@/components/CoverPicker'
import { deletePersonalBook, rematchPersonalBook, setPersonalCover } from '@/lib/actions/personals'
import type { BookMatch } from '@/lib/bookApi'
import { confirmDialog } from '@/lib/confirm'
import type { PersonalBook } from '@/lib/personals'
import { toast } from '@/lib/toast'

/**
 * The "Edit book" page for a personal book, laid out like the club's: the
 * cover, the book it's matched to, and removing it. (The rating and note are
 * edited on the book's own page, as they are for club books.)
 */
export default function PersonalBookEditor({ book }: { book: PersonalBook }) {
  const router = useRouter()
  const [search, setSearch] = useState(book.title)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function chooseCover(url: string) {
    setError(null)
    startTransition(async () => {
      const result = await setPersonalCover(book.id, url)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast(url ? 'Cover changed' : 'Cover removed')
      router.refresh()
    })
  }

  function pick(match: BookMatch) {
    setError(null)
    startTransition(async () => {
      const result = await rematchPersonalBook(book.id, match)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast(`Matched to “${match.title}”`)
      router.push(`/personals/${book.id}`)
      router.refresh()
    })
  }

  async function remove() {
    const yes = await confirmDialog(`Remove “${book.title}” from your Personals?`, {
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!yes) return
    startTransition(async () => {
      const result = await deletePersonalBook(book.id)
      if (result?.error) {
        toast(result.error, 'error')
        return
      }
      toast(`Removed “${book.title}”`)
      router.push(`/members/${book.user_id}#personals`)
    })
  }

  return (
    <div className="space-y-6">
      <section className="card space-y-5 p-5 sm:p-6">
        <div>
          <p className="label">Cover</p>
          <div className="flex gap-4">
            <BookCover
              coverUrl={book.cover_url}
              title={book.title}
              author={book.author}
              className="aspect-[2/3] w-20 shrink-0 self-start"
              size="md"
            />
            <div className="min-w-0 flex-1">
              <CoverPicker
                title={book.title}
                author={book.author ?? ''}
                value={book.cover_url ?? ''}
                onChange={chooseCover}
                autoLoad
              />
            </div>
          </div>
        </div>

        <div className="relative z-20">
          <label htmlFor="personal-rematch" className="label">
            Wrong book? Pick the right one
          </label>
          <BookSearch
            id="personal-rematch"
            value={search}
            onChange={setSearch}
            onPick={pick}
            onUseTyped={() => setSearch(book.title)}
            typedLabel={() => 'None of these: leave it as it is'}
            busy={isPending}
            placeholder="Title, and the author to narrow it down"
          />
          <p className="hint">Your rating, date and note are kept.</p>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50/50 p-5">
        <div>
          <p className="text-sm font-semibold text-stone-900">Remove this book</p>
          <p className="text-sm text-stone-600">
            Takes it off your Personals, with its rating and note.
          </p>
        </div>
        <button type="button" onClick={remove} disabled={isPending} className="btn btn-danger">
          Remove book
        </button>
      </div>
    </div>
  )
}
