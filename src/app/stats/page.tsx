import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import CountUp from '@/components/CountUp'
import CoverPopover from '@/components/CoverPopover'
import ScoreBadge from '@/components/ScoreBadge'
import WordCountCard from '@/components/WordCountCard'
import { todayStr, yearOf } from '@/lib/dates'
import {
  availableYears,
  averagePace,
  averageRatingOverall,
  bestWorstRated,
  biggestDisagreement,
  booksFinished,
  distinctAuthors,
  fastestSlowestReads,
  finishedInOrder,
  finishSummaries,
  genreBreakdown,
  longestGapDays,
  longestShortestBooks,
  memberSummaries,
  mostAbandoned,
  pagesByMonth,
  pickerLeaderboard,
  quoteWall,
  raterStats,
  ratingDistribution,
  tasteMatches,
  tastePairs,
  totalDaysReading,
  totalPagesRead,
  totalWordsInYear,
  type TastePair,
} from '@/lib/stats'
import {
  deadlineRecords,
  eraBreakdown,
  lengthVsScore,
  mobyDicks,
  mostAgreed,
  pagesByMember,
  pickKarma,
  selfLove,
} from '@/lib/funStats'
import ReactionBar from '@/components/ReactionBar'
import { reactionCounts, summarizeReactions, type ReactionRow } from '@/lib/reactions'
import { WORDS_PER_PAGE } from '@/lib/wordCount'
import type { Book, Profile } from '@/lib/types'

export const metadata: Metadata = { title: 'Stats' }

function Award({
  label,
  book,
  detail,
}: {
  label: string
  book: Book | null | undefined
  detail?: string
}) {
  if (!book) return null
  return (
    <Link
      href={`/books/${book.id}`}
      className="card group flex items-center gap-4 p-4 transition-shadow hover:shadow-md"
    >
      <BookCover
        coverUrl={book.cover_url}
        title={book.title}
        author={book.author}
        className="h-24 w-16 shrink-0"
            size="sm"
      />
      <div className="min-w-0">
        <p className="eyebrow text-accent">{label}</p>
        <p className="mt-1 line-clamp-2 font-serif text-lg leading-snug font-semibold text-stone-900 group-hover:underline">
          {book.title}
        </p>
        {detail && <p className="mt-0.5 text-sm text-stone-500">{detail}</p>}
      </div>
    </Link>
  )
}

function Leaderboard({
  title,
  subtitle,
  rows,
}: {
  title: string
  subtitle: string
  rows: { profile: Profile; averageRating: number; detail: string; books?: Book[]; booksTitle?: string }[]
}) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="section-title">{title}</h2>
      <p className="text-sm text-stone-500">{subtitle}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-stone-400">Not enough ratings yet.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {rows.map((row, i) => (
            <CoverPopover
              as="li"
              key={row.profile.id}
              books={row.books ?? []}
              title={row.booksTitle ?? row.profile.display_name}
              className="group/row flex items-center gap-3 rounded-2xl"
            >
              <span className="w-4 text-sm font-semibold text-stone-400 tabular-nums">{i + 1}</span>
              <Avatar
                name={row.profile.display_name}
                url={row.profile.avatar_url}
                profileId={row.profile.id}
                size={8}
                showTooltip={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium text-stone-900">
                    {row.profile.display_name}
                  </span>
                  <span className="text-xs whitespace-nowrap text-stone-400">{row.detail}</span>
                </div>
                <div className="bar mt-1 h-3">
                  <div
                    className="grow-x bar-fill group-hover/row:bg-amber-500 group-data-open/row:bg-amber-500"
                    style={{ width: `${row.averageRating * 10}%`, animationDelay: `${i * 80}ms` }}
                  />
                </div>
              </div>
              <ScoreBadge rating={row.averageRating} size="sm" />
            </CoverPopover>
          ))}
        </ol>
      )}
    </section>
  )
}

function signed(delta: number): string {
  return `${delta > 0.04 ? '+' : delta < -0.04 ? '−' : ''}${Math.abs(delta).toFixed(1)}`
}

/** People ranked by a difference that can go either way, drawn out from a centre line. */
function DeltaList({
  title,
  subtitle,
  rows,
  empty,
}: {
  title: string
  subtitle: string
  rows: { profile: Profile; delta: number; detail: string; books?: Book[]; booksTitle?: string }[]
  empty: string
}) {
  const scale = Math.max(1, ...rows.map((row) => Math.abs(row.delta)))
  return (
    <section className="card min-w-0 p-5 sm:p-6">
      <h2 className="section-title">{title}</h2>
      <p className="text-sm text-stone-500">{subtitle}</p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-stone-400">{empty}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {rows.map((row, i) => (
            <CoverPopover
              as="li"
              key={row.profile.id}
              books={row.books ?? []}
              title={row.booksTitle ?? row.profile.display_name}
              className="flex items-center gap-3 rounded-2xl"
            >
              <Avatar
                name={row.profile.display_name}
                url={row.profile.avatar_url}
                profileId={row.profile.id}
                size={8}
                showTooltip={false}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-medium text-stone-900">
                    {row.profile.display_name}
                  </span>
                  <span className="text-xs whitespace-nowrap text-stone-400">{row.detail}</span>
                </div>
                <div className="bar relative mt-1 h-3">
                  <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-ink/40" />
                  <span
                    className={`grow-x absolute inset-y-0 ${
                      row.delta >= 0
                        ? 'left-1/2 rounded-r-full bg-emerald-400'
                        : 'right-1/2 rounded-l-full bg-rose-400'
                    }`}
                    style={{
                      width: `${(Math.abs(row.delta) / scale) * 50}%`,
                      transformOrigin: row.delta >= 0 ? 'left' : 'right',
                      animationDelay: `${i * 80}ms`,
                    }}
                  />
                </div>
              </div>
              <span
                className={`chip min-w-12 justify-center tabular-nums ${
                  row.delta > 0.04 ? 'bg-emerald-200' : row.delta < -0.04 ? 'bg-rose-200' : 'bg-stone-100'
                }`}
              >
                {signed(row.delta)}
              </span>
            </CoverPopover>
          ))}
        </ol>
      )}
    </section>
  )
}

function TasteRow({ label, pair, tone }: { label: string; pair: TastePair; tone: string }) {
  return (
    <div className={`rounded-2xl border-2 border-ink p-4 ${tone}`}>
      <p className="eyebrow">{label}</p>
      <div className="mt-2 flex items-center gap-3">
        <div className="flex -space-x-2">
          <Avatar name={pair.a.display_name} url={pair.a.avatar_url} size={10} showTooltip={false} profileId={pair.a.id} />
          <Avatar name={pair.b.display_name} url={pair.b.avatar_url} size={10} showTooltip={false} profileId={pair.b.id} />
        </div>
        <div className="min-w-0">
          <p className="font-serif text-lg leading-tight font-semibold text-stone-900">
            {pair.a.display_name} &amp; {pair.b.display_name}
          </p>
          <p className="text-sm text-stone-600">
            {pair.averageGap < 0.05
              ? 'Identical scores'
              : `${pair.averageGap.toFixed(1)} points apart on average`}{' '}
            across {pair.sharedBooks} books
          </p>
        </div>
      </div>
    </div>
  )
}

function stackHeight(pages: number): string {
  // ~0.05 mm of thickness per printed page (two pages per sheet).
  const inches = (pages * 0.05) / 25.4
  if (inches >= 12) return `${(inches / 12).toFixed(1)} feet`
  return `${inches.toFixed(1)} inches`
}

export default async function StatsPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>
}) {
  const { year: yearParam } = await searchParams
  const supabase = await createClient()

  const [
    { data: books },
    { data: ratingsNotes },
    { data: profiles },
    { data: quotes },
    { data: finishes },
    { data: reactionRows },
    {
      data: { user },
    },
  ] = await Promise.all([
      supabase.from('books').select('*'),
      supabase.from('ratings_notes').select('*'),
      supabase.from('profiles').select('*'),
      supabase.from('quotes').select('*'),
      supabase.from('book_finishes').select('*'),
      // Missing (null) until the reactions migration has been run.
      supabase.from('reactions').select('note_id, quote_id, user_id, emoji'),
      getSessionUser(supabase),
    ])

  const allBooks = books ?? []
  const p = profiles ?? []

  const years = availableYears(allBooks)
  const year = years.find((y) => String(y) === yearParam) ?? null

  // Everything below is scoped to the selected year (or all time).
  const b = year
    ? allBooks.filter(
        (book) =>
          book.status === 'finished' && book.date_finished && yearOf(book.date_finished) === year
      )
    : allBooks.filter((book) => book.status === 'finished')
  const bookIds = new Set(b.map((book) => book.id))
  const rn = (ratingsNotes ?? []).filter((r) => bookIds.has(r.book_id))
  const q = (quotes ?? []).filter((quote) => bookIds.has(quote.book_id))

  const count = booksFinished(b)
  const pages = totalPagesRead(b)
  const hours = Math.round((pages * WORDS_PER_PAGE) / 250 / 60)
  const authors = distinctAuthors(b)
  const pace = averagePace(b)
  const avgRating = averageRatingOverall(rn)
  const gap = longestGapDays(b)

  const shelf = finishedInOrder(b)
  const months = pagesByMonth(b, year)
  const maxMonthPages = Math.max(1, ...months.map((m) => m.pages))
  const busiest = months.reduce<(typeof months)[number] | null>(
    (best, m) => (m.pages > (best?.pages ?? 0) ? m : best),
    null
  )

  const { longest, shortest } = longestShortestBooks(b)
  const { fastest, slowest } = fastestSlowestReads(b)
  const { best, worst } = bestWorstRated(b, rn)
  const disagreements = biggestDisagreement(b, rn)
  const abandoned = mostAbandoned(b, rn)
  const racers = finishSummaries(b, finishes ?? [], p)
  const quickest = racers
    .filter((r) => r.fastest)
    .sort((x, y) => x.fastest!.days - y.fastest!.days)[0]
  const distribution = ratingDistribution(rn)
  const maxDistribution = Math.max(1, ...distribution)
  const totalRatings = distribution.reduce((sum, n) => sum + n, 0)
  const members = memberSummaries(b, rn, q, p).filter(
    (m) => m.ratingCount > 0 || m.pickCount > 0 || m.quoteCount > 0 || m.dnfCount > 0
  )
  const { closest, furthest } = tasteMatches(rn, p)
  const pickers = pickerLeaderboard(b, rn, p)
  const raters = raterStats(rn, p)
  const genres = genreBreakdown(b)
  const maxGenreCount = Math.max(1, ...genres.map((g) => g.count))
  const quotesWithContext = quoteWall(q, b, p)
  const reactions = reactionRows as ReactionRow[] | null
  const quoteReactions =
    reactions &&
    summarizeReactions(reactions, 'quote_id', user?.id ?? null, new Map(p.map((m) => [m.id, m.display_name])))
  const likes = reactionCounts(reactions ?? [], 'quote_id')
  const mostLiked = [...quotesWithContext]
    .filter((quote) => likes.has(quote.id))
    .sort((x, y) => likes.get(y.id)! - likes.get(x.id)!)[0]
  const wordsYear = year ?? yearOf(todayStr())

  const f = (finishes ?? []).filter((finish) => bookIds.has(finish.book_id))
  const agreed = mostAgreed(b, rn)
  const karma = pickKarma(b, rn, p)
  const selfLovers = selfLove(b, rn, p)
  const pairs = tastePairs(rn, p)
  const mapMembers = p
    .filter((m) => pairs.some((pair) => pair.a.id === m.id || pair.b.id === m.id))
    .sort((x, y) => x.display_name.localeCompare(y.display_name))
  const gapBetween = (x: string, y: string) =>
    pairs.find((pair) => (pair.a.id === x && pair.b.id === y) || (pair.a.id === y && pair.b.id === x))
  // Colours run from the club's closest pair (green) to its furthest (red).
  const minGap = Math.min(...pairs.map((pair) => pair.averageGap))
  const gapRange = Math.max(0.1, Math.max(...pairs.map((pair) => pair.averageGap)) - minGap)
  const readers = pagesByMember(b, rn, f, p)
  const maxReaderPages = Math.max(1, ...readers.map((r) => r.pages))
  const lengths = lengthVsScore(b, rn)
  const lengthGap = lengths ? lengths.longAverage - lengths.shortAverage : 0
  const deadlines = new Map(deadlineRecords(b, f, p).map((d) => [d.profile.id, d]))
  const eras = eraBreakdown(b)
  const maxEraCount = Math.max(1, ...eras.map((era) => era.books.length))
  const oldest = [...b].filter((book) => book.publish_year).sort((x, y) => x.publish_year! - y.publish_year!)[0]

  const scopeLabel = year ? `in ${year}` : 'together'

  // The books behind each figure, for the covers that pop up on hover.
  const newestFirst = [...shelf].reverse()
  const booksInMonth = (key: string) => shelf.filter((book) => book.date_finished?.slice(0, 7) === key)
  const booksInGenre = (genre: string) =>
    newestFirst.filter((book) => (book.genre || 'Uncategorized') === genre)
  const booksPickedBy = (id: string) => newestFirst.filter((book) => book.picked_by === id)
  const booksScored = (score: number) => {
    const ids = new Set(
      rn.filter((r) => r.rating !== null && Math.floor(r.rating) === score).map((r) => r.book_id)
    )
    return newestFirst.filter((book) => ids.has(book.id))
  }
  // Who crossed the line first and last on each book (needs two finishers).
  const finishedFirst = new Map<string, Book[]>()
  const finishedLast = new Map<string, Book[]>()
  for (const book of newestFirst) {
    const order = (finishes ?? [])
      .filter((f) => f.book_id === book.id)
      .sort((x, y) => x.finished_at.localeCompare(y.finished_at))
    if (order.length < 2) continue
    const first = order[0].user_id
    const last = order[order.length - 1].user_id
    finishedFirst.set(first, [...(finishedFirst.get(first) ?? []), book])
    finishedLast.set(last, [...(finishedLast.get(last) ?? []), book])
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Stats</h1>
          <p className="mt-1 text-sm text-stone-500">Everything we&apos;ve read, recapped.</p>
        </div>
        {years.length > 0 && (
          <nav
            aria-label="Time range"
            className="no-scrollbar -mx-1 flex max-w-full gap-1 overflow-x-auto rounded-full bg-stone-200/70 p-1"
          >
            {[null, ...years].map((y) => {
              const active = y === year
              return (
                <Link
                  key={y ?? 'all'}
                  href={y ? `/stats?year=${y}` : '/stats'}
                  scroll={false}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full border-2 px-3 py-0.5 text-sm font-extrabold whitespace-nowrap transition-colors ${
                    active ? 'border-ink bg-sun text-ink' : 'border-transparent text-stone-600 hover:text-ink'
                  }`}
                >
                  {y ?? 'All time'}
                </Link>
              )
            })}
          </nav>
        )}
      </div>

      {count === 0 ? (
        <p className="empty-state">
          No finished books {year ? `in ${year}` : 'yet'}. Stats appear here as soon as the club
          wraps up its first book.
        </p>
      ) : (
        <>
          {/* Hero */}
          <section className="overflow-hidden rounded-3xl border-2 border-ink bg-ink text-stone-100 shadow-[0_5px_0_0_#a8a29e]">
            <div className="px-5 pt-6 sm:px-8 sm:pt-8">
              <p className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
                {year ? `${year} in review` : 'The story so far'}
              </p>
              <h2 className="mt-2 text-3xl leading-tight font-semibold text-white sm:text-5xl">
                <CountUp value={count} /> {count === 1 ? 'book' : 'books'} read {scopeLabel}
              </h2>

              <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                {[
                  { label: 'Pages turned', value: pages, decimals: 0 },
                  { label: 'Hours of reading', value: hours, decimals: 0 },
                  { label: 'Different authors', value: authors, decimals: 0 },
                  ...(avgRating !== null
                    ? [{ label: 'Average rating', value: avgRating, decimals: 1 }]
                    : []),
                ].map((stat) => (
                  <div key={stat.label}>
                    <dd className="font-serif text-3xl font-semibold text-white sm:text-4xl">
                      <CountUp value={stat.value} decimals={stat.decimals} />
                    </dd>
                    <dt className="mt-0.5 text-sm text-stone-400">{stat.label}</dt>
                  </div>
                ))}
              </dl>
            </div>

            {/* The shelf: every book, in the order we read them */}
            {/* A sideways scroller clips whatever pokes out above it, so the room a
                hovered cover lifts into is padding inside the scroller. */}
            <div className="no-scrollbar mt-5 flex items-end gap-3 overflow-x-auto px-5 pt-2 pb-6 sm:px-8 sm:pb-8">
              {shelf.map((book, i) => (
                <Link
                  key={book.id}
                  href={`/books/${book.id}`}
                  title={book.title}
                  className="rise-in shrink-0 transition-transform hover:-translate-y-1.5"
                  style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
                >
                  <BookCover
                    coverUrl={book.cover_url}
                    title={book.title}
                    author={book.author}
                    className="h-32 w-[5.33rem] sm:h-40 sm:w-[6.67rem]"
                  />
                </Link>
              ))}
            </div>
          </section>

          {/* Fun facts */}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                big: stackHeight(pages),
                text: 'of paper if you stacked every page we read',
              },
              pace !== null
                ? { big: `${pace.toFixed(1)} pages`, text: 'a day is our average pace' }
                : null,
              busiest && busiest.pages > 0
                ? {
                    big: busiest.label,
                    text: `was our biggest month: ${busiest.pages.toLocaleString()} pages`,
                  }
                : null,
              gap !== null
                ? { big: `${gap} days`, text: 'was our longest wait between finishing books' }
                : {
                    big: `${totalDaysReading(b).toLocaleString()} days`,
                    text: 'spent with a book on the go',
                  },
            ]
              .filter((fact): fact is { big: string; text: string } => fact !== null)
              .map((fact) => (
                <li key={fact.text} className="card p-4">
                  <p className="font-serif text-2xl font-semibold text-stone-900">{fact.big}</p>
                  <p className="mt-0.5 text-sm text-stone-500">{fact.text}</p>
                </li>
              ))}
          </ul>

          {/* Timeline */}
          {months.length > 1 && (
            <section className="card p-5 sm:p-6">
              <h2 className="section-title">Pages by month</h2>
              <p className="text-sm text-stone-500">
                Counted in the month each book was finished. Hover or tap a bar to see the books.
              </p>
              <div className="no-scrollbar mt-5 overflow-x-auto">
                <ol
                  className="grid h-48 items-end gap-1.5 sm:gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${months.length}, minmax(3rem, 1fr))`,
                    minWidth: `${months.length * 3.25}rem`,
                  }}
                >
                  {months.map((month, i) => (
                    <CoverPopover
                      as="li"
                      key={month.key}
                      books={booksInMonth(month.key)}
                      title={`Finished in ${month.label}`}
                      className="group/month relative flex h-full flex-col justify-end rounded-xl"
                    >
                      {month.pages > 0 && (
                        <span
                          data-popover-anchor
                          className="mb-1 text-center text-[11px] font-medium text-stone-500 tabular-nums"
                        >
                          {month.pages.toLocaleString()}
                        </span>
                      )}
                      <span
                        className={`grow-y block rounded-t-xl ${
                          month.pages > 0
                            ? 'border-2 border-b-0 border-ink bg-amber-400 group-hover/month:bg-amber-500 group-data-open/month:bg-amber-500'
                            : 'bg-stone-200'
                        }`}
                        style={{
                          height: month.pages > 0 ? `${Math.max(6, (month.pages / maxMonthPages) * 78)}%` : '3px',
                          animationDelay: `${Math.min(i, 16) * 40}ms`,
                        }}
                      />
                      <span className="mt-1.5 text-center text-[11px] whitespace-nowrap text-stone-400">
                        {month.label}
                      </span>
                    </CoverPopover>
                  ))}
                </ol>
              </div>
            </section>
          )}

          {/* Awards */}
          <section>
            <h2 className="section-title mb-3">The awards</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Award
                label="Crowd favorite"
                book={best?.book}
                detail={best ? `${best.rating.toFixed(1)} / 10 average` : undefined}
              />
              <Award
                label="Wooden spoon"
                book={worst && worst.book.id !== best?.book.id ? worst.book : null}
                detail={worst ? `${worst.rating.toFixed(1)} / 10 average` : undefined}
              />
              <Award
                label="Most divisive"
                book={disagreements[0]?.book}
                detail={
                  disagreements[0]
                    ? `Scores from ${disagreements[0].min} to ${disagreements[0].max}`
                    : undefined
                }
              />
              <Award
                label="Everyone agreed"
                book={agreed && agreed.book.id !== disagreements[0]?.book.id ? agreed.book : null}
                detail={
                  agreed
                    ? agreed.min === agreed.max
                      ? `All ${agreed.count} gave it ${agreed.min}`
                      : `All ${agreed.count} scores between ${agreed.min} and ${agreed.max}`
                    : undefined
                }
              />
              <Award
                label="The one that got away"
                book={abandoned?.book}
                detail={
                  abandoned
                    ? `${abandoned.count} ${abandoned.count === 1 ? 'person' : 'people'} didn’t finish it`
                    : undefined
                }
              />
              <Award
                label="The marathon"
                book={longest}
                detail={longest ? `${longest.page_count?.toLocaleString()} pages` : undefined}
              />
              <Award
                label="The quick one"
                book={shortest && shortest.id !== longest?.id ? shortest : null}
                detail={shortest ? `${shortest.page_count} pages` : undefined}
              />
              <Award
                label="Couldn’t put it down"
                book={fastest?.book}
                detail={fastest ? `${fastest.pace.toFixed(1)} pages a day` : undefined}
              />
              <Award
                label="Fastest to the finish"
                book={quickest?.fastest?.book}
                detail={
                  quickest?.fastest
                    ? `${quickest.profile.display_name}, in ${quickest.fastest.days} ${
                        quickest.fastest.days === 1 ? 'day' : 'days'
                      }`
                    : undefined
                }
              />
              <Award
                label="The slow burn"
                book={slowest && slowest.book.id !== fastest?.book.id ? slowest.book : null}
                detail={slowest ? `${slowest.pace.toFixed(1)} pages a day` : undefined}
              />
            </div>
          </section>

          {/* How we rate */}
          {totalRatings > 0 && (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card p-5 sm:p-6">
                <h2 className="section-title">How we score</h2>
                <p className="text-sm text-stone-500">
                  All {totalRatings} ratings{year ? ` from ${year}` : ''}, by score. Half points
                  count with the number below. Hover or tap a bar to see the books.
                </p>
                <ol className="mt-5 grid h-40 grid-cols-10 items-end gap-1.5 sm:gap-2">
                  {distribution.map((n, i) => (
                    <CoverPopover
                      as="li"
                      key={i}
                      books={booksScored(i + 1)}
                      title={`Books someone gave ${i + 1}${i < 9 ? ` or ${i + 1}.5` : ''}`}
                      className="group/score flex h-full flex-col justify-end rounded-xl"
                    >
                      {n > 0 && (
                        <span
                          data-popover-anchor
                          className="mb-1 text-center text-xs font-medium text-stone-500 tabular-nums"
                        >
                          {n}
                        </span>
                      )}
                      <span
                        className={`grow-y block rounded-t-xl transition-[filter] group-hover/score:brightness-90 group-data-open/score:brightness-90 ${n > 0 ? 'border-2 border-b-0 border-ink' : ''}`}
                        style={{
                          height: n > 0 ? `${Math.max(6, (n / maxDistribution) * 80)}%` : '3px',
                          backgroundColor:
                            n > 0 ? `hsl(${(i / 9) * 120}, 75%, 72%)` : 'var(--color-stone-200)',
                          animationDelay: `${i * 50}ms`,
                        }}
                      />
                      <span className="mt-1.5 text-center text-xs font-semibold text-stone-500 tabular-nums">
                        {i + 1}
                      </span>
                    </CoverPopover>
                  ))}
                </ol>
              </section>

              <section className="card flex flex-col p-5 sm:p-6">
                <h2 className="section-title">Taste test</h2>
                <p className="text-sm text-stone-500">
                  Whose scores line up — and whose really don&apos;t.
                </p>
                {closest ? (
                  <div className="mt-4 grid flex-1 content-start gap-3">
                    <TasteRow label="Most in sync" pair={closest} tone="bg-emerald-100" />
                    {furthest && furthest.averageGap > closest.averageGap && (
                      <TasteRow label="Agree to disagree" pair={furthest} tone="bg-rose-100" />
                    )}
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-stone-400">
                    This unlocks once two people have rated at least two of the same books.
                  </p>
                )}
              </section>
            </div>
          )}

          {/* Members */}
          {members.length > 0 && (
            <section>
              <h2 className="section-title mb-3">The readers</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {members.map((m) => (
                  <li key={m.profile.id} className="card flex flex-col p-4">
                    <div className="flex items-center gap-3">
                      <Avatar
                        name={m.profile.display_name}
                        url={m.profile.avatar_url}
                        profileId={m.profile.id}
                        size={11}
                        showTooltip={false}
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/members/${m.profile.id}`}
                          className="block truncate font-serif text-lg font-semibold text-stone-900 hover:underline"
                        >
                          {m.profile.display_name}
                        </Link>
                        <div className="text-xs text-stone-500">
                          <CoverPopover
                            as="span"
                            books={booksPickedBy(m.profile.id)}
                            title={`${m.profile.display_name}’s picks`}
                            className={
                              m.pickCount > 0
                                ? 'rounded font-bold underline decoration-dotted underline-offset-2 hover:text-ink'
                                : ''
                            }
                          >
                            {m.pickCount} {m.pickCount === 1 ? 'pick' : 'picks'}
                          </CoverPopover>{' '}
                          · {m.quoteCount}{' '}
                          {m.quoteCount === 1 ? 'quote' : 'quotes'}
                          {m.dnfCount > 0 && ` · ${m.dnfCount} unfinished`}
                        </div>
                      </div>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-2xl bg-stone-100 px-2 py-2">
                        <dd className="font-serif text-xl font-semibold text-stone-900 tabular-nums">
                          {m.averageGiven !== null ? m.averageGiven.toFixed(1) : '—'}
                        </dd>
                        <dt className="text-[11px] text-stone-500">avg score given</dt>
                      </div>
                      <div className="rounded-2xl bg-stone-100 px-2 py-2">
                        <dd className="font-serif text-xl font-semibold text-stone-900 tabular-nums">
                          {m.averagePickRating !== null ? m.averagePickRating.toFixed(1) : '—'}
                        </dd>
                        <dt className="text-[11px] text-stone-500">avg for their picks</dt>
                      </div>
                    </dl>
                    <div className="mt-3 space-y-1.5 text-sm">
                      {m.favorite && (
                        <p className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-stone-600">
                            <span className="text-stone-400">Loved </span>
                            <Link href={`/books/${m.favorite.book.id}`} className="font-medium text-stone-800 hover:underline">
                              {m.favorite.book.title}
                            </Link>
                          </span>
                          <ScoreBadge rating={m.favorite.rating} size="sm" decimals={0} />
                        </p>
                      )}
                      {m.leastFavorite && m.leastFavorite.rating < (m.favorite?.rating ?? 0) && (
                        <p className="flex items-center justify-between gap-2">
                          <span className="min-w-0 truncate text-stone-600">
                            <span className="text-stone-400">Not so much </span>
                            <Link href={`/books/${m.leastFavorite.book.id}`} className="font-medium text-stone-800 hover:underline">
                              {m.leastFavorite.book.title}
                            </Link>
                          </span>
                          <ScoreBadge rating={m.leastFavorite.rating} size="sm" decimals={0} />
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Race to the finish */}
          {racers.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="section-title">Race to the finish</h2>
              <p className="text-sm text-stone-500">
                From the “I finished it!” button: who crosses the line first, who keeps everyone
                waiting, and how often each person met the due date.
              </p>
              <div className="no-scrollbar mt-4 overflow-x-auto">
                <table className="w-full min-w-[26rem] text-sm">
                  <thead className="text-left text-xs font-semibold tracking-wider text-stone-500 uppercase">
                    <tr>
                      <th className="pb-2 font-semibold">Reader</th>
                      <th className="pb-2 text-center font-semibold">Finished 1st</th>
                      <th className="pb-2 text-center font-semibold">Finished last</th>
                      <th className="pb-2 text-center font-semibold">On time</th>
                      <th className="pb-2 text-right font-semibold">Avg. days</th>
                      <th className="pb-2 text-right font-semibold">Books logged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {racers.map((r) => (
                      <tr key={r.profile.id}>
                        <td className="py-2.5">
                          <span className="flex items-center gap-2 font-medium text-stone-900">
                            <Avatar
                              name={r.profile.display_name}
                              url={r.profile.avatar_url}
                              profileId={r.profile.id}
                              size={7}
                              showTooltip={false}
                            />
                            {r.profile.display_name}
                          </span>
                        </td>
                        <td className="py-2.5 text-center">
                          <CoverPopover
                            as="span"
                            books={finishedFirst.get(r.profile.id) ?? []}
                            title={`${r.profile.display_name} finished first`}
                            className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-bold tabular-nums ${
                              r.firsts > 0 ? 'border-2 border-ink bg-sun text-ink' : 'text-stone-300'
                            }`}
                          >
                            {r.firsts}
                          </CoverPopover>
                        </td>
                        <td className="py-2.5 text-center">
                          <CoverPopover
                            as="span"
                            books={finishedLast.get(r.profile.id) ?? []}
                            title={`${r.profile.display_name} finished last`}
                            className={`inline-flex h-7 min-w-7 items-center justify-center rounded-full px-2 font-bold tabular-nums ${
                              r.lasts > 0 ? 'border-2 border-ink bg-rose-200 text-ink' : 'text-stone-300'
                            }`}
                          >
                            {r.lasts}
                          </CoverPopover>
                        </td>
                        <td className="py-2.5 text-center">
                          {deadlines.has(r.profile.id) ? (
                            <CoverPopover
                              as="span"
                              books={deadlines.get(r.profile.id)!.lateBooks}
                              title={`${r.profile.display_name} finished after the due date`}
                              className="rounded-full px-2 font-bold text-stone-700 tabular-nums"
                            >
                              {deadlines.get(r.profile.id)!.onTime}/{deadlines.get(r.profile.id)!.total}
                            </CoverPopover>
                          ) : (
                            <span className="text-stone-300">—</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right text-stone-700 tabular-nums">
                          {r.averageDays !== null ? r.averageDays.toFixed(0) : '—'}
                        </td>
                        <td className="py-2.5 text-right text-stone-500 tabular-nums">
                          {r.finishCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Leaderboard
              title="Best picker"
              subtitle="Average rating of the books each person picked. Hover or tap a row to see them."
              rows={pickers.map((x) => ({
                profile: x.profile,
                averageRating: x.averageRating,
                detail: `${x.bookCount} ${x.bookCount === 1 ? 'pick' : 'picks'}`,
                books: booksPickedBy(x.profile.id),
                booksTitle: `${x.profile.display_name}’s picks`,
              }))}
            />
            <Leaderboard
              title="Softest touch → toughest critic"
              subtitle="Average rating each person hands out."
              rows={raters.map((x) => ({
                profile: x.profile,
                averageRating: x.averageRating,
                detail: `${x.ratingCount} ${x.ratingCount === 1 ? 'rating' : 'ratings'}`,
              }))}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <DeltaList
              title="Pick karma"
              subtitle="What everyone else gives your picks, minus what you give theirs. Positive: you get more than you give."
              empty="This unlocks once people have rated each other’s picks."
              rows={karma.map((k) => ({
                profile: k.profile,
                delta: k.delta,
                detail: `gets ${k.received.toFixed(1)} · gives ${k.given.toFixed(1)}`,
              }))}
            />
            <DeltaList
              title="Self-love score"
              subtitle="How much higher you score your own picks than everyone else does. Hover or tap a row to see them."
              empty="This unlocks once someone has rated their own pick."
              rows={selfLovers.map((s) => ({
                profile: s.profile,
                delta: s.delta,
                detail: `own ${s.own.toFixed(1)} · others ${s.others.toFixed(1)}`,
                books: s.books,
                booksTitle: `${s.profile.display_name}’s own picks`,
              }))}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {mapMembers.length > 1 && (
              <section className="card min-w-0 p-5 sm:p-6">
                <h2 className="section-title">Taste map</h2>
                <p className="text-sm text-stone-500">
                  How many points apart each pair scores, on the books they both rated. Green is
                  our closest pair, red the furthest apart.
                </p>
                <div className="no-scrollbar mt-4 overflow-x-auto">
                  <table className="mx-auto border-separate border-spacing-1.5">
                    <thead>
                      <tr>
                        <td />
                        {mapMembers.map((m) => (
                          <th key={m.id} className="pb-1 font-normal">
                            <Avatar name={m.display_name} url={m.avatar_url} profileId={m.id} size={9} />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {mapMembers.map((row) => (
                        <tr key={row.id}>
                          <th className="pr-1 font-normal">
                            <Avatar name={row.display_name} url={row.avatar_url} profileId={row.id} size={9} />
                          </th>
                          {mapMembers.map((col) => {
                            const pair = row.id === col.id ? undefined : gapBetween(row.id, col.id)
                            return (
                              <td
                                key={col.id}
                                title={
                                  pair
                                    ? `${row.display_name} & ${col.display_name}: ${pair.averageGap.toFixed(1)} apart across ${pair.sharedBooks} books`
                                    : undefined
                                }
                                className={`h-12 w-14 rounded-xl text-center text-sm font-extrabold tabular-nums ${
                                  pair ? 'border-2 border-ink text-ink' : 'bg-stone-100 text-stone-300'
                                }`}
                                style={
                                  pair
                                    ? {
                                        backgroundColor: `hsl(${120 * (1 - (pair.averageGap - minGap) / gapRange)}, 75%, 78%)`,
                                      }
                                    : undefined
                                }
                              >
                                {pair ? pair.averageGap.toFixed(1) : row.id === col.id ? '' : '–'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {readers.length > 0 && (
              <section className="card min-w-0 p-5 sm:p-6">
                <h2 className="section-title">Pages turned</h2>
                <p className="text-sm text-stone-500">
                  The books each person finished or scored. The club&apos;s {pages.toLocaleString()}{' '}
                  pages come to {mobyDicks(pages)}.
                </p>
                <ol className="mt-4 space-y-3">
                  {readers.map((r, i) => (
                    <CoverPopover
                      as="li"
                      key={r.profile.id}
                      books={r.books}
                      title={`${r.profile.display_name} read`}
                      className="group/row flex items-center gap-3 rounded-2xl"
                    >
                      <Avatar
                        name={r.profile.display_name}
                        url={r.profile.avatar_url}
                        profileId={r.profile.id}
                        size={8}
                        showTooltip={false}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-medium text-stone-900">
                            {r.profile.display_name}
                          </span>
                          <span className="text-xs whitespace-nowrap text-stone-400">
                            {r.books.length} {r.books.length === 1 ? 'book' : 'books'}
                          </span>
                        </div>
                        <div className="bar mt-1 h-3">
                          <div
                            className="grow-x bar-fill bg-violet-300 group-hover/row:bg-violet-400 group-data-open/row:bg-violet-400"
                            style={{
                              width: `${(r.pages / maxReaderPages) * 100}%`,
                              animationDelay: `${i * 80}ms`,
                            }}
                          />
                        </div>
                      </div>
                      <span className="w-14 text-right font-semibold text-stone-900 tabular-nums">
                        {r.pages.toLocaleString()}
                      </span>
                    </CoverPopover>
                  ))}
                </ol>
              </section>
            )}
          </div>

          {(lengths || eras.length > 0) && (
            <div className="grid gap-6 lg:grid-cols-2">
              {lengths && (
                <section className="card min-w-0 p-5 sm:p-6">
                  <h2 className="section-title">Do long books score worse?</h2>
                  <p className="text-sm text-stone-500">
                    {Math.abs(lengthGap) < 0.3
                      ? 'Not really: length makes no real difference to our scores.'
                      : lengthGap < 0
                        ? `Yes: the longer half scores ${Math.abs(lengthGap).toFixed(1)} lower.`
                        : `No: the longer half scores ${lengthGap.toFixed(1)} higher.`}{' '}
                    Hover or tap to see the books.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    {[
                      {
                        label: `Under ${lengths.cutoff} pages`,
                        score: lengths.shortAverage,
                        books: lengths.shortBooks,
                        tone: 'bg-sky-100',
                      },
                      {
                        label: `${lengths.cutoff} pages and up`,
                        score: lengths.longAverage,
                        books: lengths.longBooks,
                        tone: 'bg-amber-100',
                      },
                    ].map((half) => (
                      <CoverPopover
                        key={half.label}
                        books={half.books}
                        title={half.label}
                        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-ink p-4 text-center ${half.tone}`}
                      >
                        <ScoreBadge rating={half.score} size="lg" />
                        <p className="text-sm font-bold text-ink">{half.label}</p>
                        <p className="text-xs text-stone-600">{half.books.length} books</p>
                      </CoverPopover>
                    ))}
                  </div>
                </section>
              )}

              {eras.length > 0 && (
                <section className="card min-w-0 p-5 sm:p-6">
                  <h2 className="section-title">By era</h2>
                  <p className="text-sm text-stone-500">
                    When our books were first published
                    {oldest ? `. Oldest: ${oldest.title} (${oldest.publish_year})` : ''}. Hover or tap
                    a decade to see the books.
                  </p>
                  <ul className="mt-4 space-y-1">
                    {eras.map((era, i) => (
                      <CoverPopover
                        as="li"
                        key={era.key}
                        books={era.books}
                        title={`First published: ${era.label}`}
                        className="group/era grid grid-cols-[4.5rem_1fr_1.5rem] items-center gap-3 rounded-xl py-1 text-sm"
                      >
                        <span className="text-stone-700 group-hover/era:text-ink group-data-open/era:font-bold group-data-open/era:text-ink">
                          {era.label}
                        </span>
                        <span className="bar h-3">
                          <span
                            className="grow-x block h-full rounded-full bg-rose-300 group-hover/era:bg-rose-400 group-data-open/era:bg-rose-400"
                            style={{
                              width: `${(era.books.length / maxEraCount) * 100}%`,
                              animationDelay: `${i * 60}ms`,
                            }}
                          />
                        </span>
                        <span className="text-right font-semibold text-stone-900 tabular-nums">
                          {era.books.length}
                        </span>
                      </CoverPopover>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5 sm:p-6">
              <h2 className="section-title">Genres</h2>
              <p className="text-sm text-stone-500">Hover or tap a genre to see the books.</p>
              <ul className="mt-4 space-y-1">
                {genres.map((g, i) => (
                  <CoverPopover
                    as="li"
                    key={g.genre}
                    books={booksInGenre(g.genre)}
                    title={g.genre}
                    className="group/genre grid grid-cols-[minmax(0,9.5rem)_1fr_1.5rem] items-center gap-3 rounded-xl py-1 text-sm"
                  >
                    <span className="truncate text-stone-700 group-hover/genre:text-ink group-data-open/genre:font-bold group-data-open/genre:text-ink">
                      {g.genre}
                    </span>
                    <span className="bar h-3">
                      <span
                        className="grow-x block h-full rounded-full bg-sky-300 group-hover/genre:bg-sky-400 group-data-open/genre:bg-sky-400"
                        style={{
                          width: `${(g.count / maxGenreCount) * 100}%`,
                          animationDelay: `${i * 60}ms`,
                        }}
                      />
                    </span>
                    <span className="text-right font-semibold text-stone-900 tabular-nums">
                      {g.count}
                    </span>
                  </CoverPopover>
                ))}
              </ul>
            </section>

            <section className="card p-5 sm:p-6">
              <h2 className="section-title">Biggest disagreements</h2>
              {disagreements.length === 0 ? (
                <p className="mt-4 text-sm text-stone-400">
                  None yet — everyone&apos;s been suspiciously aligned.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {disagreements.slice(0, 5).map((d) => (
                    <li key={d.book.id} className="flex items-center justify-between gap-3 text-sm">
                      <Link
                        href={`/books/${d.book.id}`}
                        className="truncate font-medium text-stone-900 hover:underline"
                      >
                        {d.book.title}
                      </Link>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-stone-400">
                        <ScoreBadge rating={d.min} size="sm" decimals={0} />
                        to
                        <ScoreBadge rating={d.max} size="sm" decimals={0} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <WordCountCard totalWords={totalWordsInYear(allBooks, wordsYear)} year={wordsYear} />

          <section>
            <h2 className="section-title mb-3">Quote wall</h2>
            {quotesWithContext.length === 0 ? (
              <p className="empty-state">
                No quotes saved yet. Add favorite lines from any book&apos;s page.
              </p>
            ) : (
              <>
              {mostLiked && (
                <figure className="card mb-5 bg-sun p-5 sm:p-6">
                  <figcaption className="eyebrow">
                    Most-liked line · {likes.get(mostLiked.id)}{' '}
                    {likes.get(mostLiked.id) === 1 ? 'reaction' : 'reactions'}
                  </figcaption>
                  <blockquote className="mt-2 font-serif text-xl leading-relaxed text-ink italic sm:text-2xl">
                    “{mostLiked.quote_text}”
                  </blockquote>
                  <p className="mt-2 text-sm text-stone-700">
                    <Link href={`/books/${mostLiked.book_id}`} className="font-bold hover:underline">
                      {mostLiked.bookTitle}
                    </Link>{' '}
                    · saved by {mostLiked.authorName}
                  </p>
                </figure>
              )}
              <ul className="gap-4 sm:columns-2 lg:columns-3">
                {quotesWithContext.map((quote) => (
                  // The gap is padding, not margin, so each card's shadow stays with
                  // it instead of spilling into the top of the next column.
                  <li key={quote.id} className="break-inside-avoid pb-5">
                    <div className="card bg-amber-50 p-4">
                      <blockquote className="font-serif leading-relaxed text-stone-800 italic">
                        “{quote.quote_text}”
                      </blockquote>
                      <p className="mt-2 text-xs text-stone-500">
                        <Link href={`/books/${quote.book_id}`} className="font-medium hover:underline">
                          {quote.bookTitle}
                        </Link>
                        {quote.page_number ? `, p. ${quote.page_number}` : ''} · saved by{' '}
                        {quote.authorName}
                      </p>
                      {quoteReactions && (
                        <ReactionBar
                          target={{ quoteId: quote.id }}
                          reactions={quoteReactions[quote.id] ?? []}
                          className="mt-3"
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}
