import CoverPopover, { type PopoverBook } from '@/components/CoverPopover'
import { personalStats, type PersonalBook } from '@/lib/personals'

// Only what the pop-up needs crosses to the browser.
const slim = (books: PersonalBook[]): PopoverBook[] =>
  books.map(({ id, title, author, cover_url }) => ({ id, title, author, cover_url }))

function Bars({
  rows,
}: {
  rows: { label: string; count: number; title: string; books: PersonalBook[] }[]
}) {
  const most = Math.max(1, ...rows.map((r) => r.count))
  return (
    <ul>
      {rows.map((row) => (
        <CoverPopover
          as="li"
          key={row.label}
          books={slim(row.books)}
          title={row.title}
          hrefBase="/personals"
          passThrough
          className="group/bar flex items-center gap-2 rounded-lg py-[3px] text-xs font-bold text-stone-600 hover:text-ink"
        >
          <span className="w-16 shrink-0 text-right">{row.label}</span>
          <span className="h-4 flex-1">
            <span
              data-popover-anchor
              className="block h-full transition-colors group-hover/bar:bg-amber-400 min-w-[2px] rounded-full border-2 border-ink bg-sun"
              style={{
                width: `${(row.count / most) * 100}%`,
                visibility: row.count ? 'visible' : 'hidden',
              }}
            />
          </span>
          <span className="w-6 shrink-0 tabular-nums">{row.count}</span>
        </CoverPopover>
      ))}
    </ul>
  )
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="panel p-3 text-center">
      <p className="font-serif text-2xl font-semibold text-ink">{value}</p>
      <p className="text-xs font-bold text-stone-500">{label}</p>
    </div>
  )
}

/**
 * What a member's personal reading says about them. Nothing here leans on
 * when a book was logged, only on the books themselves.
 */
export default function PersonalStats({ books, isMe }: { books: PersonalBook[]; isMe: boolean }) {
  const stats = personalStats(books)
  if (stats.count < 5) return null
  const extremes = [
    stats.longest && {
      label: 'Longest',
      book: stats.longest,
      detail: `${stats.longest.page_count} pages`,
    },
    stats.shortest && {
      label: 'Shortest',
      book: stats.shortest,
      detail: `${stats.shortest.page_count} pages`,
    },
    stats.oldest && { label: 'Oldest', book: stats.oldest, detail: `${stats.oldest.publish_year}` },
    stats.newest && { label: 'Newest', book: stats.newest, detail: `${stats.newest.publish_year}` },
  ].filter((x): x is { label: string; book: PersonalBook; detail: string } => Boolean(x))

  return (
    <div className="card mt-4 space-y-5 p-5 sm:p-6">
      <div>
        <p className="eyebrow">Outside the club</p>
        <h3 className="font-serif text-xl font-semibold text-ink">
          {isMe ? 'What kind of reader you are' : 'What kind of reader'}
        </h3>
      </div>

      {stats.traits.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {stats.traits.map((trait) => (
            <CoverPopover
              as="li"
              key={trait.name}
              books={slim(trait.books ?? [])}
              title={trait.name}
              hrefBase="/personals"
              className="chip bg-sun px-3 py-1.5 text-sm"
            >
              <span aria-hidden>{trait.emoji}</span>{' '}
              <span className="font-extrabold">{trait.name}</span>
              <span className="font-bold text-stone-600"> · {trait.why}</span>
            </CoverPopover>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile value={String(stats.count)} label="books" />
        <Tile value={stats.pages ? stats.pages.toLocaleString('en-US') : '–'} label="pages" />
        <Tile value={stats.averagePages ? String(stats.averagePages) : '–'} label="pages a book" />
        <Tile
          value={stats.averageRating !== null ? `${stats.averageRating.toFixed(1)}★` : '–'}
          label={`average of ${stats.rated} rated`}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        {stats.rated > 0 && (
          <div>
            <p className="label mb-2">How the stars fall</p>
            <Bars
              rows={[5, 4, 3, 2, 1].map((n) => ({
                label: '★'.repeat(n),
                count: stats.ratingCounts[n - 1],
                title: `${n}-star reads`,
                books: stats.ratingBooks[n - 1],
              }))}
            />
          </div>
        )}
        {stats.decades.length > 1 && (
          <div>
            <p className="label mb-2">When the books were written</p>
            <Bars rows={stats.decades.map((d) => ({ ...d, title: `Written in the ${d.label}` }))} />
          </div>
        )}
        {stats.authors.length > 0 && stats.authors[0].count > 1 && (
          <div>
            <p className="label mb-2">Most-read authors</p>
            <Bars
              rows={stats.authors
                .filter((a) => a.count > 1)
                .map((a) => ({
                  label: a.name.split(' ').pop() ?? a.name,
                  count: a.count,
                  title: `By ${a.name}`,
                  books: a.books,
                }))}
            />
            <p className="hint mt-2">{stats.distinctAuthors} different authors in all.</p>
          </div>
        )}
        {extremes.length > 0 && (
          <div>
            <p className="label mb-2">The extremes</p>
            <dl className="space-y-1.5 text-sm">
              {extremes.map((x) => (
                <CoverPopover
                  key={x.label}
                  books={slim([x.book])}
                  title={`${x.label}: ${x.detail}`}
                  hrefBase="/personals"
                  className="flex gap-2 rounded-lg"
                >
                  <dt className="w-16 shrink-0 text-xs font-extrabold text-stone-500">{x.label}</dt>
                  <dd className="min-w-0">
                    <span className="font-serif font-semibold text-ink">{x.book.title}</span>
                    <span className="text-stone-500"> · {x.detail}</span>
                  </dd>
                </CoverPopover>
              ))}
            </dl>
          </div>
        )}
      </div>

      {stats.insights.length > 0 && (
        <ul className="space-y-1 text-sm text-stone-700">
          {stats.insights.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
