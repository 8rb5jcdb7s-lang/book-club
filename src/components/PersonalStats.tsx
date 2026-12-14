import CoverPopover, { type PopoverBook } from '@/components/CoverPopover'
import { starText } from '@/components/Stars'
import StatsPages from '@/components/StatsPages'
import { deepStats, sharedShelf, type Group } from '@/lib/personalInsights'
import { personalStats, type PersonalBook } from '@/lib/personals'

type OtherBook = Parameters<typeof sharedShelf>[1][number]

// Only what the pop-up needs crosses to the browser.
const slim = (books: PersonalBook[]): PopoverBook[] =>
  books.map(({ id, title, author, cover_url }) => ({ id, title, author, cover_url }))

function Bars({
  rows,
  wide = false,
}: {
  rows: {
    label: string
    count: number
    title: string
    books: PersonalBook[]
    /** Shown at the end in place of the count, e.g. an average. */
    value?: string
    /** What the bar's length stands for, when it isn't the count. */
    size?: number
  }[]
  /** Room for longer labels, such as genres and full names. */
  wide?: boolean
}) {
  const most = Math.max(0.0001, ...rows.map((r) => r.size ?? r.count))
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
          <span className={`${wide ? 'w-28 truncate sm:w-36' : 'w-16'} shrink-0 text-right`}>
            {row.label}
          </span>
          <span className="h-4 flex-1">
            <span
              data-popover-anchor
              className="block h-full transition-colors group-hover/bar:bg-amber-400 min-w-[2px] rounded-full border-2 border-ink bg-sun"
              style={{
                width: `${((row.size ?? row.count) / most) * 100}%`,
                visibility: (row.size ?? row.count) ? 'visible' : 'hidden',
              }}
            />
          </span>
          <span className={`${row.value ? 'w-12' : 'w-6'} shrink-0 tabular-nums`}>
            {row.value ?? row.count}
          </span>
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
export default function PersonalStats({
  books,
  isMe,
  others = [],
  names = {},
}: {
  books: PersonalBook[]
  isMe: boolean
  /** Other members' personal books and names, for the shared-shelf page. */
  others?: OtherBook[]
  names?: Record<string, string>
}) {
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

  const overview = (
    <>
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
    </>
  )

  const deep = deepStats(books)
  const shared = sharedShelf(books, others, new Map(Object.entries(names)))
  const stars = (value: number | null) => (value === null ? '–' : `${value.toFixed(1)}★`)
  const byCount = (groups: Group[], title: (g: Group) => string) =>
    groups.map((g) => ({ label: g.label, count: g.count, title: title(g), books: g.books }))
  const byStars = (groups: Group[], title: (g: Group) => string) =>
    groups
      .filter((g) => g.average !== null)
      .map((g) => ({
        label: g.label,
        count: g.count,
        title: `${title(g)} · ${stars(g.average)} across ${g.rated}`,
        books: g.books,
        value: stars(g.average),
        size: g.average ?? 0,
      }))
  const byPages = (groups: Group[], title: (g: Group) => string) =>
    groups.map((g) => ({
      label: g.label,
      count: g.count,
      title: title(g),
      books: g.books,
      value: g.pages.toLocaleString('en-US'),
      size: g.pages,
    }))
  const share = (part: number, whole: number) =>
    whole ? `${Math.round((part / whole) * 100)}%` : '–'
  const picks = (rows: { label: string; book: PersonalBook | null; detail: string }[]) => (
    <dl className="space-y-1.5 text-sm">
      {rows
        .filter((row): row is { label: string; book: PersonalBook; detail: string } =>
          Boolean(row.book)
        )
        .map((row) => (
          <CoverPopover
            key={row.label}
            books={slim([row.book])}
            title={`${row.label}: ${row.detail}`}
            hrefBase="/personals"
            className="flex gap-2 rounded-lg"
          >
            <dt className="w-24 shrink-0 text-xs font-extrabold text-stone-500">{row.label}</dt>
            <dd className="min-w-0">
              <span className="font-serif font-semibold text-ink">{row.book.title}</span>
              <span className="text-stone-500"> · {row.detail}</span>
            </dd>
          </CoverPopover>
        ))}
    </dl>
  )
  const shelf = (title: string, list: PersonalBook[], detail: (b: PersonalBook) => string) => (
    <ul className="space-y-1.5 text-sm">
      {list.map((book) => (
        <CoverPopover
          as="li"
          key={book.id}
          books={slim([book])}
          title={title}
          hrefBase="/personals"
          className="rounded-lg"
        >
          <span className="font-serif font-semibold text-ink">{book.title}</span>
          <span className="text-stone-500"> · {detail(book)}</span>
        </CoverPopover>
      ))}
    </ul>
  )

  const judgedGenres = deep.genres.filter((g) => g.rated >= 3)
  const genresPage = deep.genres.length > 1 && (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile value={String(deep.genres.length)} label="genres" />
        <Tile value={share(deep.fiction, deep.fiction + deep.nonfiction)} label="fiction" />
        <Tile value={share(deep.nonfiction, deep.fiction + deep.nonfiction)} label="nonfiction" />
        <Tile
          value={share(deep.genres[0].count, stats.count)}
          label={deep.genres[0].label.toLowerCase()}
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="label mb-2">What gets read</p>
          <Bars wide rows={byCount(deep.genres, (g) => g.label)} />
        </div>
        {judgedGenres.length > 1 && (
          <div>
            <p className="label mb-2">How each genre scores</p>
            <Bars
              wide
              rows={byStars(
                [...judgedGenres].sort((a, b) => b.average! - a.average!),
                (g) => g.label
              )}
            />
            <p className="hint mt-2">Genres with three or more rated books.</p>
          </div>
        )}
      </div>
      {deep.lovedGenre && deep.toughGenre && (
        <ul className="space-y-1 text-sm text-stone-700">
          <li>
            • Best-loved: {deep.lovedGenre.label}, {stars(deep.lovedGenre.average)} across{' '}
            {deep.lovedGenre.rated}.
          </li>
          <li>
            • Hardest to please in: {deep.toughGenre.label}, {stars(deep.toughGenre.average)} across{' '}
            {deep.toughGenre.rated}.
          </li>
        </ul>
      )}
    </>
  )

  const authorsPage = stats.distinctAuthors > 4 && (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile value={String(stats.distinctAuthors)} label="authors" />
        <Tile value={String(deep.oneAndDone)} label="read only once" />
        <Tile
          value={deep.repeatShare === null ? '–' : `${Math.round(deep.repeatShare * 100)}%`}
          label="of books by a repeat author"
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        {deep.authorsByPages.length > 1 && (
          <div>
            <p className="label mb-2">Most pages by one author</p>
            <Bars wide rows={byPages(deep.authorsByPages, (g) => `By ${g.label}`)} />
          </div>
        )}
        {deep.lovedAuthors.length > 1 && (
          <div>
            <p className="label mb-2">Best-loved authors</p>
            <Bars wide rows={byStars(deep.lovedAuthors, (g) => `By ${g.label}`)} />
            <p className="hint mt-2">Authors with two or more rated books.</p>
          </div>
        )}
      </div>
      {deep.readMoreOf.length > 0 && (
        <div>
          <p className="label mb-2">Five stars, and nothing else by them yet</p>
          {shelf('Read more of', deep.readMoreOf, (b) => b.author ?? '')}
        </div>
      )}
    </>
  )

  const lengthPage = deep.pages > 0 && (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile value={`~${deep.hours.toLocaleString('en-US')}`} label="hours of reading" />
        <Tile value={`~${Math.round(deep.hours / 24)}`} label="days, non-stop" />
        <Tile value={`${deep.stackMetres.toFixed(1)} m`} label="of pages, stacked" />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="label mb-2">How long the books are</p>
          <Bars rows={byCount(deep.lengths, (g) => `${g.label} pages`)} />
        </div>
        <div>
          <p className="label mb-2">Stars by length</p>
          <Bars rows={byStars(deep.lengths, (g) => `${g.label} pages`)} />
        </div>
        {deep.eras.length > 1 && (
          <div>
            <p className="label mb-2">Stars by era</p>
            <Bars rows={byStars(deep.eras, (g) => `Written ${g.label}`)} />
          </div>
        )}
        <div>
          <p className="label mb-2">Five-star extremes</p>
          {picks([
            {
              label: 'Longest 5★',
              book: deep.longestFive,
              detail: `${deep.longestFive?.page_count} pages`,
            },
            {
              label: 'Shortest 5★',
              book: deep.shortestFive,
              detail: `${deep.shortestFive?.page_count} pages`,
            },
            {
              label: 'Oldest 5★',
              book: deep.oldestFive,
              detail: `${deep.oldestFive?.publish_year}`,
            },
          ])}
        </div>
      </div>
      {deep.lowest.length > 0 && (
        <div>
          <p className="label mb-2">Didn’t land</p>
          {shelf('Two stars or fewer', deep.lowest, (b) => starText(b.rating ?? 0))}
        </div>
      )}
      <p className="hint">Hours assume about 45 pages an hour.</p>
    </>
  )

  const timelinePage = deep.dated >= 3 && (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile value={String(deep.dated)} label={`of ${stats.count} have a finish date`} />
        {deep.biggestYear && (
          <Tile
            value={deep.biggestYear.label}
            label={`biggest year: ${deep.biggestYear.pages.toLocaleString('en-US')} pages`}
          />
        )}
        {deep.bestYear && (
          <Tile value={deep.bestYear.label} label={`best year: ${stars(deep.bestYear.average)}`} />
        )}
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="label mb-2">Books a year</p>
          <Bars rows={byCount(deep.years, (g) => `Finished in ${g.label}`)} />
        </div>
        <div>
          <p className="label mb-2">Pages a year</p>
          <Bars rows={byPages(deep.years, (g) => `Finished in ${g.label}`)} />
        </div>
        <div>
          <p className="label mb-2">Time of year</p>
          <Bars rows={byCount(deep.months, (g) => `Finished in ${g.label}`)} />
        </div>
        {deep.years.filter((y) => y.average !== null).length > 1 && (
          <div>
            <p className="label mb-2">Stars by year</p>
            <Bars rows={byStars(deep.years, (g) => `Finished in ${g.label}`)} />
          </div>
        )}
      </div>
    </>
  )

  const compared = shared.readers.filter((r) => r.bothRated >= 3 && r.gap !== null)
  const closest = [...compared].sort((a, b) => a.gap! - b.gap!)[0]
  const furthest = compared.length > 1 ? [...compared].sort((a, b) => b.gap! - a.gap!)[0] : null
  const sharedPage = shared.readers.length > 0 && (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile value={String(stats.count - shared.onlyMine)} label="also read by someone here" />
        <Tile value={String(shared.onlyMine)} label="nobody else has read" />
        {closest && <Tile value={closest.name} label="closest taste" />}
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="label mb-2">Books in common</p>
          <Bars
            wide
            rows={shared.readers.map((r) => ({
              label: r.name,
              count: r.books.length,
              title: `Also read by ${r.name}`,
              books: r.books,
            }))}
          />
        </div>
        {compared.length > 0 && (
          <div>
            <p className="label mb-2">How far apart the ratings are</p>
            <Bars
              wide
              rows={[...compared]
                .sort((a, b) => a.gap! - b.gap!)
                .map((r) => ({
                  label: r.name,
                  count: r.bothRated,
                  title: `Both rated, with ${r.name}`,
                  books: r.books,
                  value: `${r.gap!.toFixed(1)}★`,
                  size: r.gap!,
                }))}
            />
            <p className="hint mt-2">Average gap on books both rated; shorter is closer.</p>
          </div>
        )}
      </div>
      {shared.splits.length > 0 && (
        <div>
          <p className="label mb-2">Where they split</p>
          <ul className="space-y-1.5 text-sm">
            {shared.splits.map((split) => (
              <CoverPopover
                as="li"
                key={`${split.book.id}-${split.name}`}
                books={slim([split.book])}
                title="Split decision"
                hrefBase="/personals"
                className="rounded-lg"
              >
                <span className="font-serif font-semibold text-ink">{split.book.title}</span>
                <span className="text-stone-500">
                  {' '}
                  · {isMe ? 'you' : 'them'} {starText(split.mine)}, {split.name}{' '}
                  {starText(split.theirs)}
                </span>
              </CoverPopover>
            ))}
          </ul>
        </div>
      )}
      {furthest && furthest !== closest && (
        <p className="text-sm text-stone-700">
          • Furthest apart: {furthest.name}, {furthest.gap!.toFixed(1)}★ on average across{' '}
          {furthest.bothRated}.
        </p>
      )}
    </>
  )

  const pages = [
    { label: 'Overview', content: overview },
    { label: 'Genres', content: genresPage },
    { label: 'Authors', content: authorsPage },
    { label: 'Length & era', content: lengthPage },
    { label: 'Over time', content: timelinePage },
    { label: 'Shared shelf', content: sharedPage },
  ].filter((page): page is { label: string; content: React.JSX.Element } => Boolean(page.content))

  return (
    <div className="card mt-4 space-y-5 p-5 sm:p-6">
      <div>
        <p className="eyebrow">Outside the club</p>
        <h3 className="font-serif text-xl font-semibold text-ink">
          {isMe ? 'What kind of reader you are' : 'What kind of reader'}
        </h3>
      </div>

      <StatsPages pages={pages} />
    </div>
  )
}
