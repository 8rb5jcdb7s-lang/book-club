'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import BookCover from '@/components/BookCover'
import BookSearch from '@/components/BookSearch'
import HoverPeek from '@/components/HoverPeek'
import {
  addPersonalBook,
  deletePersonalBook,
  importGoodreadsBooks,
  removeGoodreadsImport,
  rematchPersonalBook,
  savePersonalBook,
} from '@/lib/actions/personals'
import type { BookMatch } from '@/lib/bookApi'
import { confirmDialog } from '@/lib/confirm'
import { formatDate } from '@/lib/dates'
import { readGoodreadsExport, type ImportedBook } from '@/lib/goodreadsCsv'
import {
  needsMatch,
  PERSONAL_SORTS,
  sortPersonals,
  type PersonalBook,
  type PersonalBookFields,
  type PersonalSort,
} from '@/lib/personals'
import { toast } from '@/lib/toast'

const FIRST_SHOWN = 12
const BATCH = 6

function Stars({ value, className = '' }: { value: number; className?: string }) {
  return (
    <span
      className={`tracking-tight text-amber-500 ${className}`}
      aria-label={`${value} out of 5 stars`}
    >
      {'★'.repeat(Math.round(value))}
      <span className="text-stone-300">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  )
}

/** What's being added or edited in the dialog. */
type Draft = {
  /** The existing book, or null when adding a new one. */
  book: PersonalBook | null
  match: BookMatch | null
  title: string
  fields: PersonalBookFields
}

/**
 * A member's Personals: the books they read outside the club. Everyone can
 * look; the member themself can add, edit, remove and import from Goodreads.
 */
export default function PersonalShelf({
  books,
  isOwner,
  today,
}: {
  books: PersonalBook[]
  isOwner: boolean
  today: string
}) {
  const [showAll, setShowAll] = useState(false)
  const [sort, setSort] = useState<PersonalSort>('recent')
  const [search, setSearch] = useState('')
  // The add box stays folded away behind a button until it's wanted.
  const [adding, setAdding] = useState(books.length === 0)
  // The search text while matching a book by hand; null when that's closed.
  const [rematch, setRematch] = useState<string | null>(null)
  const unmatched = isOwner ? books.filter(needsMatch).length : 0
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<{ books: ImportedBook[]; skipped: number } | null>(null)
  const [withReviews, setWithReviews] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const dialog = useRef<HTMLDialogElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (draft && dialog.current && !dialog.current.open) dialog.current.showModal()
    if (!draft && dialog.current?.open) dialog.current.close()
  }, [draft])

  const sorted = sortPersonals(books, sort)
  const shown = showAll ? sorted : sorted.slice(0, FIRST_SHOWN)
  const imported = books.filter((b) => b.source === 'goodreads').length

  function startAdding(match: BookMatch | null) {
    const title = (match?.title ?? search).trim()
    if (!title) return
    setError(null)
    setDraft({
      book: null,
      match,
      title,
      fields: { status: 'read', rating: null, date_finished: today, note: null },
    })
  }

  function applyMatch(match: BookMatch) {
    if (!draft?.book) return
    const book = draft.book
    setError(null)
    startTransition(async () => {
      const result = await rematchPersonalBook(book.id, match)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast(`Matched to “${match.title}”`)
      setDraft(null)
    })
  }

  function startEditing(book: PersonalBook) {
    setError(null)
    setRematch(null)
    setDraft({
      book,
      match: null,
      title: book.title,
      fields: {
        status: book.status,
        rating: book.rating,
        date_finished: book.date_finished,
        note: book.note,
      },
    })
  }

  function save() {
    if (!draft) return
    setError(null)
    startTransition(async () => {
      const result = draft.book
        ? await savePersonalBook(draft.book.id, draft.fields)
        : await addPersonalBook(
            draft.match ? { match: draft.match } : { title: draft.title },
            draft.fields
          )
      if (result?.error) {
        setError(result.error)
        return
      }
      toast(draft.book ? 'Saved' : `Added “${draft.title}”`)
      setDraft(null)
      setSearch('')
    })
  }

  async function remove() {
    if (!draft?.book) return
    const book = draft.book
    setDraft(null)
    if (
      !(await confirmDialog(`Remove “${book.title}” from your Personals?`, {
        confirmLabel: 'Remove',
        danger: true,
      }))
    ) {
      return
    }
    startTransition(async () => {
      const result = await deletePersonalBook(book.id)
      toast(result?.error ?? `Removed “${book.title}”`, result?.error ? 'error' : 'ok')
    })
  }

  async function readFile(file: File | undefined) {
    if (!file) return
    setError(null)
    const result = readGoodreadsExport(await file.text())
    if (fileInput.current) fileInput.current.value = ''
    if (result.error) {
      setFound(null)
      setError(result.error)
      return
    }
    setFound({ books: result.books, skipped: result.skipped })
  }

  function runImport() {
    if (!found) return
    const all = found.books
    startTransition(async () => {
      let saved = 0
      let clubReads = 0
      for (let i = 0; i < all.length; i += BATCH) {
        setProgress(
          `Importing and finding covers… ${Math.min(i + BATCH, all.length)} of ${all.length}`
        )
        const result = await importGoodreadsBooks(all.slice(i, i + BATCH), withReviews)
        if (result.error) {
          setProgress(null)
          setError(
            saved > 0 ? `${result.error} (${saved} were imported before that.)` : result.error
          )
          return
        }
        saved += result.saved ?? 0
        clubReads += result.clubReads ?? 0
      }
      setProgress(null)
      setFound(null)
      toast(
        `Imported ${saved} ${saved === 1 ? 'book' : 'books'} from Goodreads` +
          (clubReads > 0 ? ` (left out ${clubReads} read with the club)` : '')
      )
    })
  }

  async function undoImport() {
    const yes = await confirmDialog(
      `Remove all ${imported} books that came from Goodreads? Books you added by hand stay.`,
      { confirmLabel: 'Remove them', danger: true }
    )
    if (!yes) return
    startTransition(async () => {
      const result = await removeGoodreadsImport()
      toast(result?.error ?? 'Removed the Goodreads books', result?.error ? 'error' : 'ok')
    })
  }

  const setField = <K extends keyof PersonalBookFields>(key: K, value: PersonalBookFields[K]) =>
    setDraft((d) => (d ? { ...d, fields: { ...d.fields, [key]: value } } : d))

  return (
    <div className="space-y-5">
      {isOwner && !adding && (
        <button
          type="button"
          onClick={() => {
            setAdding(true)
            requestAnimationFrame(() => document.getElementById('personal-title')?.focus())
          }}
          className="btn btn-secondary btn-sm"
        >
          + Add a book
        </button>
      )}
      {isOwner && adding && (
        <div className="card relative z-20 space-y-3 p-4">
          <button
            type="button"
            onClick={() => setAdding(false)}
            aria-label="Close"
            className="absolute top-2 right-3 text-xl leading-none font-bold text-stone-400 hover:text-ink"
          >
            ×
          </button>
          <div>
            <label htmlFor="personal-title" className="label">
              Add a book you read outside the club
            </label>
            <BookSearch
              id="personal-title"
              value={search}
              onChange={setSearch}
              onPick={(match) => startAdding(match)}
              onUseTyped={() => startAdding(null)}
              typedLabel={(typed) => `None of these: add “${typed}” without details`}
              busy={isPending}
              placeholder="Start typing a title…"
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t-2 border-stone-200 pt-3 text-sm">
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={isPending}
              className="btn btn-secondary btn-sm"
            >
              Import from Goodreads
            </button>
            <span className="text-stone-500">
              Upload your export file (Goodreads → My Books → Import and export → Export Library).
            </span>
            {imported > 0 && (
              <button
                type="button"
                onClick={undoImport}
                disabled={isPending}
                className="ml-auto text-xs font-bold text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-red-700"
              >
                Remove imported books
              </button>
            )}
          </div>

          {found && (
            <div className="panel space-y-3 p-4 text-sm">
              <p className="font-bold text-ink">
                Found {found.books.filter((b) => b.status === 'read').length} read and{' '}
                {found.books.filter((b) => b.status === 'reading').length} currently reading.
                {found.skipped > 0 && (
                  <span className="font-normal text-stone-500">
                    {' '}
                    {found.skipped} on other shelves (like to-read) are left out.
                  </span>
                )}
              </p>
              <label className="flex items-start gap-2 text-stone-700">
                <input
                  type="checkbox"
                  checked={withReviews}
                  onChange={(e) => setWithReviews(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Also bring in my Goodreads reviews as notes.{' '}
                  <span className="text-stone-500">
                    Everyone in the club will be able to read them.
                  </span>
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={runImport}
                  disabled={isPending || found.books.length === 0}
                  className="btn btn-primary btn-sm"
                >
                  {progress ?? `Import ${found.books.length} books`}
                </button>
                <button
                  type="button"
                  onClick={() => setFound(null)}
                  disabled={isPending}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {error && !draft && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
        </div>
      )}

      {unmatched > 0 && (
        <p className="panel bg-amber-50 p-3 text-sm text-stone-700">
          <span className="font-extrabold text-ink">
            {unmatched} {unmatched === 1 ? 'book needs' : 'books need'} a match.
          </span>{' '}
          We couldn’t place {unmatched === 1 ? 'it' : 'them'} automatically, so the cover or details
          are missing. Tap <span className="font-bold">Fix match</span> on the marked{' '}
          {unmatched === 1 ? 'one' : 'ones'}.
        </p>
      )}

      {sorted.length > 1 && (
        <div className="flex justify-end">
          <label className="flex items-center gap-2 text-sm font-bold text-stone-600">
            Sort by
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as PersonalSort)}
              className="input w-auto py-1.5 pr-8 font-bold"
            >
              {Object.entries(PERSONAL_SORTS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {sorted.length === 0 ? (
        <p className="empty-state">
          {isOwner
            ? 'Nothing here yet. Add a book above, or import your Goodreads history.'
            : 'No personal books yet.'}
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-4 md:grid-cols-5 lg:grid-cols-6">
          {shown.map((book, index) => (
            <li
              key={book.id}
              // Previews for the right-hand covers open leftwards (six across on wide screens).
              data-flip={index % 6 >= 4 ? '' : undefined}
              className="group/item flex min-w-0 flex-col"
            >
              <Link href={`/personals/${book.id}`} className="group/shelf relative block">
                <BookCover
                  coverUrl={book.cover_url}
                  title={book.title}
                  author={book.author}
                  className="aspect-[2/3] w-full"
                  size="md"
                />
                {book.status === 'reading' && (
                  <span className="chip absolute -top-2 -right-1 bg-sky-200 px-2 text-[10px] shadow-[0_2px_0_0_var(--color-ink)]">
                    Reading
                  </span>
                )}
                {isOwner && needsMatch(book) && (
                  <span className="chip absolute -top-2 -left-1 bg-amber-200 px-2 text-[10px] shadow-[0_2px_0_0_var(--color-ink)]">
                    Needs a match
                  </span>
                )}
                <HoverPeek
                  title={book.title}
                  author={book.author}
                  facts={
                    [
                      book.genre,
                      book.page_count ? `${book.page_count} pages` : null,
                      book.publish_year ? String(book.publish_year) : null,
                    ].filter(Boolean) as string[]
                  }
                  synopsis={book.synopsis ?? book.note ?? null}
                  flip="auto"
                />
                <p className="mt-2.5 line-clamp-2 font-serif text-sm leading-snug font-semibold text-stone-900 group-hover/shelf:underline">
                  {book.title}
                </p>
              </Link>
              {book.author && <p className="line-clamp-1 text-xs text-stone-500">{book.author}</p>}
              {book.rating !== null && <Stars value={book.rating} className="mt-0.5 text-sm" />}
              {book.status === 'read' && book.date_finished && (
                <p className="text-[11px] text-stone-400">{formatDate(book.date_finished)}</p>
              )}
              {book.note && (
                <p
                  className="mt-1 line-clamp-3 text-xs leading-snug text-stone-600 italic"
                  title={book.note}
                >
                  {book.note}
                </p>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => startEditing(book)}
                  className="mt-1 self-start text-xs font-bold text-accent hover:underline"
                >
                  {needsMatch(book) ? 'Fix match' : 'Edit'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {sorted.length > FIRST_SHOWN && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          className="btn btn-secondary btn-sm"
        >
          {showAll ? 'Show fewer' : `Show all ${sorted.length}`}
        </button>
      )}

      {isOwner && (
        <dialog
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault()
            if (!isPending) setDraft(null)
          }}
          onClick={(e) => {
            if (e.target === dialog.current && !isPending) setDraft(null)
          }}
          className={`confirm-dialog m-auto w-[min(92vw,26rem)] ${rematch !== null ? 'overflow-visible' : ''} rounded-3xl border-2 border-ink bg-white p-0 text-ink shadow-[0_6px_0_0_var(--color-ink)] backdrop:bg-ink/40`}
        >
          {draft && (
            <form
              className="space-y-4 p-6"
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
            >
              <div>
                <p className="eyebrow">
                  {draft.book ? 'Edit personal book' : 'Add to your Personals'}
                </p>
                <p className="mt-1 font-serif text-lg leading-snug font-semibold">{draft.title}</p>
              </div>

              {draft.book &&
                (rematch === null ? (
                  <button
                    type="button"
                    onClick={() => setRematch(draft.title)}
                    className={
                      needsMatch(draft.book)
                        ? 'panel block w-full bg-amber-50 p-3 text-left text-sm'
                        : 'text-xs font-bold text-accent hover:underline'
                    }
                  >
                    {needsMatch(draft.book) ? (
                      <>
                        <span className="font-extrabold text-ink">We couldn’t place this one.</span>{' '}
                        <span className="font-bold text-accent">Find it in our search →</span>
                        <span className="block text-xs text-stone-500">
                          Fills in the cover, synopsis and details. Your rating, date and note stay.
                        </span>
                      </>
                    ) : (
                      'Wrong book or cover? Find it in our search'
                    )}
                  </button>
                ) : (
                  <div className="relative z-10">
                    <label htmlFor="rematch-title" className="label">
                      Pick the right book
                    </label>
                    <BookSearch
                      id="rematch-title"
                      value={rematch}
                      onChange={setRematch}
                      onPick={applyMatch}
                      onUseTyped={() => setRematch(null)}
                      typedLabel={() => 'None of these: leave it as it is'}
                      busy={isPending}
                      placeholder="Title, and the author to narrow it down"
                    />
                    <p className="hint">Your rating, date and note are kept.</p>
                  </div>
                ))}

              <div className="flex gap-2">
                {(['read', 'reading'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={draft.fields.status === status}
                    onClick={() => setField('status', status)}
                    className={`btn btn-sm ${draft.fields.status === status ? 'bg-sun' : 'btn-secondary'}`}
                  >
                    {status === 'read' ? 'Finished it' : 'Reading now'}
                  </button>
                ))}
              </div>

              <div>
                <p className="label">Your rating</p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
                      aria-pressed={draft.fields.rating === n}
                      // Tapping the current rating again clears it.
                      onClick={() => setField('rating', draft.fields.rating === n ? null : n)}
                      className={`text-3xl leading-none transition-transform hover:scale-110 ${
                        draft.fields.rating !== null && n <= draft.fields.rating
                          ? 'text-amber-500'
                          : 'text-stone-300'
                      }`}
                    >
                      ★
                    </button>
                  ))}
                  <span className="ml-2 text-xs text-stone-500">
                    {draft.fields.rating === null ? 'Not rated' : `${draft.fields.rating} of 5`}
                  </span>
                </div>
              </div>

              {draft.fields.status === 'read' && (
                <div>
                  <label htmlFor="personal-finished" className="label">
                    Finished on
                  </label>
                  <input
                    id="personal-finished"
                    type="date"
                    max={today}
                    value={draft.fields.date_finished ?? ''}
                    onChange={(e) => setField('date_finished', e.target.value || null)}
                    className="input"
                  />
                </div>
              )}

              <div>
                <label htmlFor="personal-note" className="label">
                  What you thought <span className="font-normal text-stone-400">(optional)</span>
                </label>
                <textarea
                  id="personal-note"
                  rows={3}
                  maxLength={2000}
                  value={draft.fields.note ?? ''}
                  onChange={(e) => setField('note', e.target.value || null)}
                  className="input"
                />
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {draft.book && (
                  <button
                    type="button"
                    onClick={remove}
                    disabled={isPending}
                    className="btn btn-ghost btn-sm hover:text-red-700"
                  >
                    Remove
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  disabled={isPending}
                  className="btn btn-secondary ml-auto"
                >
                  Cancel
                </button>
                <button type="submit" disabled={isPending} className="btn btn-primary">
                  {isPending ? 'Saving…' : draft.book ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          )}
        </dialog>
      )}
    </div>
  )
}
