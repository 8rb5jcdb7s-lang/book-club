'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import BookSearch from '@/components/BookSearch'
import PersonalFieldsForm from '@/components/PersonalFieldsForm'
import CoverPicker from '@/components/CoverPicker'
import {
  deletePersonalBook,
  rematchPersonalBook,
  savePersonalBook,
  setPersonalCover,
} from '@/lib/actions/personals'
import type { BookMatch } from '@/lib/bookApi'
import { confirmDialog } from '@/lib/confirm'
import type { PersonalBook, PersonalBookFields } from '@/lib/personals'
import { toast } from '@/lib/toast'

/**
 * On a personal book's own page, for its owner: one row of buttons, and
 * beneath it whichever of them is open. Editing uses the same form as the
 * profile; "Fix match" swaps the book for the right one from our search.
 */
export default function PersonalActions({
  book,
  today,
  needsMatch,
}: {
  book: PersonalBook
  today: string
  needsMatch: boolean
}) {
  const router = useRouter()
  const [fields, setFields] = useState<PersonalBookFields | null>(null)
  const [search, setSearch] = useState<string | null>(null)
  const [covers, setCovers] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function openEdit() {
    setError(null)
    setSearch(null)
    setCovers(false)
    setFields({
      status: book.status,
      rating: book.rating,
      date_finished: book.date_finished,
      note: book.note,
    })
  }

  function openSearch() {
    setError(null)
    setFields(null)
    setCovers(false)
    setSearch(book.title)
    requestAnimationFrame(() => document.getElementById('page-rematch')?.focus())
  }

  function save() {
    if (!fields) return
    setError(null)
    startTransition(async () => {
      const result = await savePersonalBook(book.id, fields)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast('Saved')
      setFields(null)
      router.refresh()
    })
  }

  function openCovers() {
    setError(null)
    setFields(null)
    setSearch(null)
    setCovers(true)
  }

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
      setSearch(null)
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
    <div className="space-y-4">
      {needsMatch && search === null && (
        <p className="panel bg-amber-50 p-3 text-sm text-stone-700">
          <span className="font-extrabold text-ink">We couldn’t place this one,</span> so its cover
          or details may be missing. Use Fix match to find it in our search.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => (fields ? setFields(null) : openEdit())}
          aria-expanded={fields !== null}
          className={`btn ${fields ? 'bg-sun' : 'btn-secondary'}`}
        >
          {book.rating === null && !book.note ? 'Rate it or add a note' : 'Edit rating and note'}
        </button>
        <button
          type="button"
          onClick={() => (search !== null ? setSearch(null) : openSearch())}
          aria-expanded={search !== null}
          className={`btn ${search !== null ? 'bg-sun' : needsMatch ? 'btn-primary' : 'btn-secondary'}`}
        >
          {needsMatch ? 'Fix match' : 'Wrong book?'}
        </button>
        <button
          type="button"
          onClick={() => (covers ? setCovers(false) : openCovers())}
          aria-expanded={covers}
          className={`btn ${covers ? 'bg-sun' : 'btn-secondary'}`}
        >
          Change cover
        </button>
      </div>

      {fields && (
        <form
          className="panel space-y-4 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <PersonalFieldsForm
            fields={fields}
            onChange={(key, value) => setFields((f) => (f ? { ...f, [key]: value } : f))}
            today={today}
            idPrefix="page-personal"
          />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={isPending}
              className="btn btn-ghost btn-sm hover:text-red-700"
            >
              Remove
            </button>
            <button
              type="button"
              onClick={() => setFields(null)}
              disabled={isPending}
              className="btn btn-secondary ml-auto"
            >
              Cancel
            </button>
            <button type="submit" disabled={isPending} className="btn btn-primary">
              {isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {covers && (
        <div className="panel p-4">
          <CoverPicker
            title={book.title}
            author={book.author ?? ''}
            value={book.cover_url ?? ''}
            onChange={chooseCover}
            autoLoad
          />
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      )}

      {search !== null && (
        <div className="panel relative z-20 p-4">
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
      )}
    </div>
  )
}
