'use client'

import { useSessionValue } from '@/lib/useSessionValue'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import BookCover from '@/components/BookCover'
import BookSearch from '@/components/BookSearch'
import HoverPeek from '@/components/HoverPeek'
import PersonalFieldsForm from '@/components/PersonalFieldsForm'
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
  // Remembered for the visit: open a book, come back, and the shelf is as you left it.
  const shelfKey = `shelf:${books[0]?.user_id ?? 'mine'}`
  const [shown_, setShown] = useSessionValue(`${shelfKey}:all`, '')
  const showAll = shown_ === 'yes'
  const setShowAll = (all: boolean) => setShown(all ? 'yes' : '')
  const [sort_, setSort_] = useSessionValue(`${shelfKey}:sort`, 'recent')
  const sort = sort_ as PersonalSort
  const setSort = (next: PersonalSort) => setSort_(next)
  const [search, setSearch] = useState('')
  // The add box stays folded away behind a button until it's wanted.
  // Arriving from the welcome page with "?import=goodreads" opens the import steps.
  const cameToImport = useSearchParams().get('import') === 'goodreads'
  const [adding, setAdding] = useState(books.length === 0 || (isOwner && cameToImport))
  const [importing, setImporting] = useState(cameToImport)
  const [dragging, setDragging] = useState(false)
  // The search text while matching a book by hand; null when that's closed.
  const [rematch, setRematch] = useState<string | null>(null)
  const unmatched = isOwner ? books.filter(needsMatch).length : 0
  // Narrowed to just the books that need a match, from the banner.
  const [onlyUnmatched, setOnlyUnmatched] = useState(false)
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

  // Coming back from a book lands on that book. The shelf does this itself,
  // once it's really on the page: the browser's own jump to "#personal-…"
  // fires too early whenever the profile is still loading (as it is after an
  // edit), and the Back button carries no such address at all.
  useEffect(() => {
    const fromAddress = window.location.hash.match(/^#personal-(.+)$/)?.[1]
    let remembered: string | null = null
    try {
      remembered = window.sessionStorage.getItem(`${shelfKey}:last`)
    } catch {
      // Private browsing: only the address is there to go on.
    }
    // The book last opened from here wins: the address may be left over from an earlier return.
    const target = remembered ?? fromAddress
    if (!target || !books.some((b) => b.id === target)) return
    // It may sit beyond the first few; open the whole shelf if so.
    if (!document.getElementById(`personal-${target}`)) setShown('yes')

    // Tried a few times, as the page above settles into place; dropped the
    // moment the reader starts scrolling for themself.
    let live = true
    const stop = () => {
      live = false
    }
    const land = () => {
      if (!live) return
      document.getElementById(`personal-${target}`)?.scrollIntoView({ block: 'center' })
    }
    const timers = [0, 150, 500, 1200].map((ms) => window.setTimeout(land, ms))
    // Used up once it has been landed on, so a later visit starts at the top.
    timers.push(
      window.setTimeout(() => {
        try {
          window.sessionStorage.removeItem(`${shelfKey}:last`)
        } catch {}
      }, 1300)
    )
    const inputs = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const
    inputs.forEach((name) => window.addEventListener(name, stop, { passive: true, once: true }))
    return () => {
      stop()
      timers.forEach((timer) => window.clearTimeout(timer))
      inputs.forEach((name) => window.removeEventListener(name, stop))
    }
    // Once, when the shelf arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sorted = sortPersonals(books, sort)
  const narrowed = onlyUnmatched && unmatched > 0
  const shown = narrowed
    ? sorted.filter(needsMatch)
    : showAll
      ? sorted
      : sorted.slice(0, FIRST_SHOWN)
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
              onClick={() => setImporting((open) => !open)}
              disabled={isPending}
              aria-expanded={importing}
              className="btn btn-secondary btn-sm"
            >
              Import from Goodreads
            </button>
            <span className="text-stone-500">
              Your whole reading history, ratings and dates included. Takes about a minute.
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

          {importing && !found && (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragging(false)
                readFile(e.dataTransfer.files?.[0])
              }}
              className={`panel p-4 text-sm ${dragging ? 'border-ink bg-sun/30' : ''}`}
            >
              <ol className="space-y-4">
                {[
                  {
                    title: 'Open your Goodreads export page',
                    body: (
                      <>
                        <a
                          href="https://www.goodreads.com/review/import"
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          Open Goodreads ↗
                        </a>
                        <p className="hint">
                          It opens in a new tab. Sign in to Goodreads there if it asks. On a phone,
                          use the browser: the Goodreads app doesn&apos;t have this page.
                        </p>
                      </>
                    ),
                  },
                  {
                    title: 'Press “Export Library”, then the link that appears',
                    body: (
                      <p className="hint">
                        After a few seconds a link called “Your export from…” shows up under the
                        button. Press it to download the file.
                      </p>
                    ),
                  },
                  {
                    title: 'Come back here and give us the file',
                    body: (
                      <>
                        <button
                          type="button"
                          onClick={() => fileInput.current?.click()}
                          disabled={isPending}
                          className="btn btn-primary btn-sm"
                        >
                          Choose the file
                        </button>
                        <p className="hint">
                          It&apos;s called goodreads_library_export.csv and is usually in Downloads
                          (Files on an iPhone). On a computer you can also drag it onto this box.
                        </p>
                      </>
                    ),
                  },
                ].map((step, index) => (
                  <li key={step.title} className="flex gap-3">
                    <span
                      aria-hidden
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-sun font-serif text-sm font-semibold text-ink"
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 space-y-1.5">
                      <p className="font-bold text-ink">{step.title}</p>
                      {step.body}
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-4 border-t-2 border-stone-200 pt-3 text-xs text-stone-500">
                You&apos;ll see what was found before anything is added. Only books you&apos;ve read
                or are reading come over, nothing is sent back to Goodreads, and you can undo the
                whole import.
              </p>
            </div>
          )}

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
        <button
          type="button"
          onClick={() => setOnlyUnmatched((on) => !on)}
          aria-pressed={narrowed}
          className="panel block w-full bg-amber-50 p-3 text-left text-sm text-stone-700 hover:bg-amber-100"
        >
          <span className="font-extrabold text-ink">
            {unmatched} {unmatched === 1 ? 'book needs' : 'books need'} a match.
          </span>{' '}
          {narrowed ? (
            <span className="font-bold text-accent">Showing just those · back to all books</span>
          ) : (
            <>
              We couldn’t place {unmatched === 1 ? 'it' : 'them'} automatically, so details are
              missing.{' '}
              <span className="font-bold text-accent">
                Show {unmatched === 1 ? 'it' : 'them'} →
              </span>
            </>
          )}
        </button>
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
              // Where "back" from the book's page lands.
              id={`personal-${book.id}`}
              className="group/item flex min-w-0 scroll-mt-28 flex-col"
            >
              <Link
                href={`/personals/${book.id}`}
                className="group/shelf relative block"
                // Remembered so the way back lands here, whichever way back is taken.
                onClick={() => {
                  try {
                    window.sessionStorage.setItem(`${shelfKey}:last`, book.id)
                  } catch {}
                }}
              >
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

              <PersonalFieldsForm fields={draft.fields} onChange={setField} today={today} />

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
