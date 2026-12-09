'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import HoverPeek from '@/components/HoverPeek'
import ScoreBadge from '@/components/ScoreBadge'
import { formatDate } from '@/lib/dates'
import type { Book } from '@/lib/types'

export type HistoryRow = {
  book: Book & { picker?: { display_name: string; avatar_url: string | null } | null }
  days: number | null
  pace: number | null
  averageRating: number | null
  breakdown: { name: string; rating: number }[]
  /** The signed-in member hasn't rated this book (or marked it "did not finish"). */
  needsMyRating: boolean
}

const SORTS = {
  recent: 'Recently finished',
  rating: 'Highest rated',
  longest: 'Longest',
  fastest: 'Fastest read',
  title: 'Title (A–Z)',
} as const

type SortKey = keyof typeof SORTS

// Sorts descending by a numeric value, always keeping missing values last.
function byNumberDesc(get: (row: HistoryRow) => number | null) {
  return (a: HistoryRow, b: HistoryRow) => {
    const av = get(a)
    const bv = get(b)
    if (av === null && bv === null) return 0
    if (av === null) return 1
    if (bv === null) return -1
    return bv - av
  }
}

function sortRows(rows: HistoryRow[], sort: SortKey): HistoryRow[] {
  const sorted = [...rows]
  switch (sort) {
    case 'rating':
      return sorted.sort(byNumberDesc((r) => r.averageRating))
    case 'longest':
      return sorted.sort(byNumberDesc((r) => r.book.page_count))
    case 'fastest':
      return sorted.sort(byNumberDesc((r) => r.pace))
    case 'title':
      return sorted.sort((a, b) => a.book.title.localeCompare(b.book.title))
    default:
      return sorted.sort((a, b) =>
        (b.book.date_finished ?? '').localeCompare(a.book.date_finished ?? '')
      )
  }
}

// The line under each title shows whatever the shelf is currently sorted by.
function detailFor(row: HistoryRow, sort: SortKey): string {
  const { book, pace } = row
  if (sort === 'longest' && book.page_count) return `${book.page_count.toLocaleString()} pages`
  if (sort === 'fastest' && pace !== null) return `${pace.toFixed(1)} pages a day`
  if (sort === 'title' && book.author) return book.author
  return book.date_finished ? formatDate(book.date_finished) : (book.author ?? '')
}

/** The club's finished books as a shelf of covers; details live on each book's page. */
export default function BookHistory({ rows }: { rows: HistoryRow[] }) {
  const [sort, setSort] = useState<SortKey>('recent')
  const [query, setQuery] = useState('')
  const [onlyUnrated, setOnlyUnrated] = useState(false)
  // Wide screens can swap the shelf of covers for a sortable table.
  const [view, setView] = useState<'grid' | 'table'>('grid')
  const [tableSort, setTableSort] = useState<{ key: string; desc: boolean }>({
    key: 'finished',
    desc: true,
  })
  const unratedCount = rows.filter((r) => r.needsMyRating).length
  // Once the last one is rated the filter has nothing left to show.
  const showUnrated = onlyUnrated && unratedCount > 0

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool = showUnrated ? rows.filter((r) => r.needsMyRating) : rows
    const filtered = q
      ? pool.filter(
          (r) =>
            r.book.title.toLowerCase().includes(q) ||
            (r.book.author ?? '').toLowerCase().includes(q) ||
            (r.book.picker?.display_name ?? '').toLowerCase().includes(q)
        )
      : pool
    return sortRows(filtered, sort)
  }, [rows, sort, query, showUnrated])

  // One column per member who has rated anything.
  const raters = useMemo(
    () => [...new Set(rows.flatMap((r) => r.breakdown.map((b) => b.name)))].sort(),
    [rows]
  )

  const tableRows = useMemo(() => {
    const { key, desc } = tableSort
    const value = (row: HistoryRow): string | number | null => {
      if (key === 'title') return row.book.title.toLowerCase()
      if (key === 'author') return (row.book.author ?? '').toLowerCase() || null
      if (key === 'picker') return (row.book.picker?.display_name ?? '').toLowerCase() || null
      if (key === 'finished') return row.book.date_finished ?? null
      if (key === 'pages') return row.book.page_count ?? null
      if (key === 'avg') return row.averageRating
      return row.breakdown.find((b) => b.name === key)?.rating ?? null
    }
    return [...visible].sort((a, b) => {
      const av = value(a)
      const bv = value(b)
      // Blanks always sink to the bottom, whichever way it's sorted.
      if (av === null && bv === null) return 0
      if (av === null) return 1
      if (bv === null) return -1
      const order = av < bv ? -1 : av > bv ? 1 : 0
      return desc ? -order : order
    })
  }, [visible, tableSort])

  const sortBy = (key: string) =>
    setTableSort((current) =>
      current.key === key
        ? { key, desc: !current.desc }
        : // Words read best A to Z; numbers and dates, biggest first.
          { key, desc: !['title', 'author', 'picker'].includes(key) }
    )

  const heading = (key: string, label: string, align = 'text-left') => (
    <th
      scope="col"
      aria-sort={tableSort.key === key ? (tableSort.desc ? 'descending' : 'ascending') : undefined}
      className={`px-2 py-2 first:pl-3 ${align}`}
    >
      <button
        type="button"
        onClick={() => sortBy(key)}
        className="inline-flex items-center gap-1 text-xs font-extrabold tracking-wide whitespace-nowrap text-stone-600 uppercase hover:text-ink"
      >
        <span className="max-w-20 truncate" title={label}>
          {label}
        </span>
        <span aria-hidden="true" className={tableSort.key === key ? 'text-ink' : 'text-stone-300'}>
          {tableSort.key === key && !tableSort.desc ? '▲' : '▼'}
        </span>
      </button>
    </th>
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, author or picker"
          aria-label="Search books"
          className="input max-w-xs"
        />
        {unratedCount > 0 && (
          <button
            type="button"
            aria-pressed={showUnrated}
            onClick={() => setOnlyUnrated(!showUnrated)}
            className={`btn btn-sm ${showUnrated ? 'bg-sun hover:bg-amber-400' : 'btn-secondary'}`}
          >
            {!showUnrated && (
              <span
                aria-hidden
                className="mr-1.5 flex size-4 items-center justify-center rounded-full bg-red-500 text-[11px] leading-none font-extrabold text-white"
              >
                !
              </span>
            )}
            {showUnrated ? 'Show all books' : `You haven’t rated ${unratedCount}`}
          </button>
        )}
        <div
          role="group"
          aria-label="Layout"
          className="ml-auto hidden rounded-full border-2 border-ink bg-white p-0.5 md:flex"
        >
          {(['grid', 'table'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={`rounded-full px-3 py-1 text-sm font-extrabold capitalize ${
                view === option ? 'bg-sun text-ink' : 'text-stone-500 hover:text-ink'
              }`}
            >
              {option === 'grid' ? 'Covers' : 'Table'}
            </button>
          ))}
        </div>
        <label
          className={`ml-auto flex items-center gap-2 text-sm text-stone-600 md:ml-0 ${
            view === 'table' ? 'md:hidden' : ''
          }`}
        >
          Sort by
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="input w-auto py-1.5"
          >
            {Object.entries(SORTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="empty-state">
          {query.trim() ? `No books match “${query}”.` : 'Nothing here.'}
        </p>
      ) : (
        <>
          {view === 'table' && (
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b-2 border-ink bg-amber-50">
                  <tr>
                    {heading('title', 'Book')}
                    {heading('author', 'Author')}
                    {heading('picker', 'Picked by')}
                    {heading('finished', 'Finished')}
                    {heading('pages', 'Pages', 'text-right')}
                    {heading('avg', 'Avg', 'text-right')}
                    {raters.map((name) => heading(name, name, 'text-right'))}
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((row) => (
                    <tr
                      key={row.book.id}
                      className="border-b border-stone-200 last:border-0 hover:bg-amber-50/60"
                    >
                      <td className="py-2 pr-2 pl-3">
                        <Link
                          href={`/books/${row.book.id}`}
                          className="group flex min-w-44 items-center gap-3"
                        >
                          <BookCover
                            coverUrl={row.book.cover_url}
                            title={row.book.title}
                            author={row.book.author}
                            className="h-[3.75rem] w-10 shrink-0"
                            size="sm"
                            whole
                          />
                          <span className="font-serif font-semibold text-ink group-hover:underline">
                            {row.book.title}
                          </span>
                          {row.needsMyRating && (
                            <span
                              title="You haven't rated this one yet"
                              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-red-500 text-xs font-extrabold text-white"
                            >
                              !
                            </span>
                          )}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-stone-600">{row.book.author}</td>
                      <td className="max-w-28 truncate px-2 py-2 text-stone-600">
                        {row.book.picker?.display_name}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-stone-600">
                        {row.book.date_finished ? formatDate(row.book.date_finished) : ''}
                      </td>
                      <td className="px-2 py-2 text-right text-stone-600 tabular-nums">
                        {row.book.page_count?.toLocaleString()}
                      </td>
                      <td className="px-2 py-2 text-right font-extrabold text-ink tabular-nums">
                        {row.averageRating?.toFixed(1)}
                      </td>
                      {raters.map((name) => {
                        const theirs = row.breakdown.find((b) => b.name === name)
                        return (
                          <td
                            key={name}
                            className="px-2 py-2 text-right text-stone-700 tabular-nums"
                          >
                            {theirs ? theirs.rating : <span className="text-stone-300">–</span>}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ul
            className={`grid grid-cols-3 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-5 lg:grid-cols-6 ${
              view === 'table' ? 'md:hidden' : ''
            }`}
          >
            {visible.map((row, index) => {
              const { book, averageRating, breakdown, needsMyRating } = row
              return (
                <li key={book.id}>
                  <Link
                    href={`/books/${book.id}`}
                    className="group/shelf relative block transition-transform hover:z-30 hover:-translate-y-1"
                  >
                    <BookCover
                      coverUrl={book.cover_url}
                      title={book.title}
                      author={book.author}
                      className="aspect-[2/3] w-full"
                      transitionName={`cover-${book.id}`}
                    />
                    {averageRating !== null && (
                      <span className="absolute -top-2.5 -right-1 rounded-full sm:-right-2">
                        <ScoreBadge rating={averageRating} size="sm" breakdown={breakdown} />
                      </span>
                    )}
                    {needsMyRating && (
                      <>
                        <span
                          aria-hidden
                          className="absolute -top-2.5 -left-1 flex size-6 sm:-left-2 items-center justify-center rounded-full border-2 border-ink bg-red-500 text-sm leading-none font-extrabold text-white shadow-[0_2px_0_0_var(--color-ink)]"
                        >
                          !
                        </span>
                        <span
                          title="You haven't rated this one yet"
                          className="chip absolute -right-1 -bottom-2.5 sm:-right-2 bg-red-500 px-2 text-[10px] text-white shadow-[0_2px_0_0_var(--color-ink)]"
                        >
                          Rate it
                        </span>
                      </>
                    )}
                    <HoverPeek
                      title={book.title}
                      author={book.author}
                      facts={[
                        book.picker ? `Picked by ${book.picker.display_name}` : '',
                        book.page_count ? `${book.page_count.toLocaleString()} pages` : '',
                        book.genre ?? '',
                      ].filter(Boolean)}
                      synopsis={book.synopsis}
                      flip={index % 6 >= 4}
                    />
                    {book.picker && (
                      <span className="absolute -bottom-2.5 -left-1 sm:-left-2">
                        <Avatar
                          name={book.picker.display_name}
                          url={book.picker.avatar_url}
                          size={8}
                          sticker
                          tooltip={`Picked by ${book.picker.display_name}`}
                        />
                      </span>
                    )}
                  </Link>
                  <Link href={`/books/${book.id}`} className="mt-4 block hover:underline">
                    <span className="line-clamp-2 font-serif text-sm leading-snug font-semibold text-stone-900">
                      {book.title}
                    </span>
                  </Link>
                  <span className="line-clamp-1 text-xs text-stone-500">
                    {detailFor(row, sort)}
                  </span>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
