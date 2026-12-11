// The deeper cuts of a member's Personals, for the extra pages of the reader
// card: by genre, by author, by length and era, by when they were read, and
// against what other members made of the same books.
import { sameBook, type PersonalBook } from './personals.ts'

const NONFICTION = new Set([
  'True Crime',
  'Memoir & Biography',
  'Business & Economics',
  'Politics & Society',
  'Science & Technology',
  'Psychology',
  'Philosophy',
  'Religion & Spirituality',
  'Self-Help',
  'Travel & Adventure',
  'History',
  'Nonfiction',
])

export type Group = {
  label: string
  count: number
  books: PersonalBook[]
  /** Average stars of the rated ones; null with none rated. */
  average: number | null
  rated: number
  pages: number
}

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
const byStars = (a: PersonalBook, b: PersonalBook) =>
  (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title)

function group(label: string, books: PersonalBook[]): Group {
  const ratings = books.filter((b) => b.rating !== null).map((b) => b.rating as number)
  return {
    label,
    count: books.length,
    books: [...books].sort(byStars),
    average: mean(ratings),
    rated: ratings.length,
    pages: books.reduce((sum, b) => sum + (b.page_count ?? 0), 0),
  }
}

function groupBy(books: PersonalBook[], key: (b: PersonalBook) => string | null): Group[] {
  const map = new Map<string, PersonalBook[]>()
  for (const b of books) {
    const k = key(b)
    if (k === null) continue
    map.set(k, [...(map.get(k) ?? []), b])
  }
  return [...map.entries()].map(([label, list]) => group(label, list))
}

const LENGTHS: [string, number, number][] = [
  ['Under 200', 0, 199],
  ['200–299', 200, 299],
  ['300–399', 300, 399],
  ['400–499', 400, 499],
  ['500–699', 500, 699],
  ['700+', 700, Infinity],
]
const ERAS: [string, number, number][] = [
  ['Pre-1900', -Infinity, 1899],
  ['1900–49', 1900, 1949],
  ['1950–79', 1950, 1979],
  ['1980–99', 1980, 1999],
  ['2000s', 2000, 2009],
  ['2010s', 2010, 2019],
  ['2020s', 2020, Infinity],
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export type DeepStats = {
  genres: Group[]
  fiction: number
  nonfiction: number
  lovedGenre: Group | null
  toughGenre: Group | null
  /** The genre they read least of the ones they score highest. */
  authorsByPages: Group[]
  lovedAuthors: Group[]
  /** Five-star books by authors they have read nothing else by. */
  readMoreOf: PersonalBook[]
  /** Share of books by an author they came back to, 0–1. */
  repeatShare: number | null
  oneAndDone: number
  lengths: Group[]
  eras: Group[]
  pages: number
  /** Rough equivalents of all those pages. */
  hours: number
  stackMetres: number
  longestFive: PersonalBook | null
  shortestFive: PersonalBook | null
  oldestFive: PersonalBook | null
  lowest: PersonalBook[]
  /** By finish date; only books that have one. */
  dated: number
  years: Group[]
  months: Group[]
  bestYear: Group | null
  biggestYear: Group | null
}

export function deepStats(books: PersonalBook[]): DeepStats {
  const read = books.filter((b) => b.status === 'read')

  const genres = groupBy(read, (b) => b.genre?.trim() || null).sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label)
  )
  const nonfiction = read.filter((b) => b.genre && NONFICTION.has(b.genre)).length
  const fiction = read.filter((b) => b.genre && !NONFICTION.has(b.genre)).length
  const judged = genres.filter((g) => g.rated >= 3).sort((a, b) => b.average! - a.average!)
  const lovedGenre = judged[0] ?? null
  const toughGenre = judged.length > 1 ? judged[judged.length - 1] : null

  const authorKey = (b: PersonalBook) => b.author?.replace(/\s+/g, ' ').trim() || null
  const authors = groupBy(read, authorKey)
  const authorsByPages = [...authors]
    .filter((a) => a.pages > 0)
    .sort((a, b) => b.pages - a.pages)
    .slice(0, 6)
  const lovedAuthors = authors
    .filter((a) => a.rated >= 2)
    .sort((a, b) => b.average! - a.average! || b.count - a.count)
    .slice(0, 6)
  const once = new Set(authors.filter((a) => a.count === 1).map((a) => a.label))
  const readMoreOf = read
    .filter((b) => (b.rating ?? 0) >= 5 && once.has(authorKey(b) ?? ''))
    .sort((a, b) => (b.date_finished ?? '').localeCompare(a.date_finished ?? ''))
    .slice(0, 10)
  const withAuthor = read.filter((b) => authorKey(b)).length
  const repeatShare = withAuthor
    ? authors.filter((a) => a.count > 1).reduce((sum, a) => sum + a.count, 0) / withAuthor
    : null

  // A page count under 40 is a catalogue slip, not a short book.
  const sized = read.filter((b) => (b.page_count ?? 0) >= 40)
  const lengths = LENGTHS.map(([label, min, max]) =>
    group(
      label,
      sized.filter((b) => b.page_count! >= min && b.page_count! <= max)
    )
  )
  const dated = read.filter((b) => b.publish_year)
  const eras = ERAS.map(([label, min, max]) =>
    group(
      label,
      dated.filter((b) => b.publish_year! >= min && b.publish_year! <= max)
    )
  ).filter((era) => era.count > 0)
  const pages = sized.reduce((sum, b) => sum + b.page_count!, 0)

  const fives = read.filter((b) => (b.rating ?? 0) >= 5)
  const fiveBySize = fives
    .filter((b) => (b.page_count ?? 0) >= 40)
    .sort((a, b) => a.page_count! - b.page_count!)
  const oldestFive =
    fives.filter((b) => b.publish_year).sort((a, b) => a.publish_year! - b.publish_year!)[0] ?? null
  const lowest = read
    .filter((b) => b.rating !== null && b.rating <= 2)
    .sort((a, b) => (a.rating as number) - (b.rating as number) || a.title.localeCompare(b.title))
    .slice(0, 10)

  const finished = read.filter((b) => /^\d{4}-\d{2}/.test(b.date_finished ?? ''))
  const years = groupBy(finished, (b) => b.date_finished!.slice(0, 4)).sort((a, b) =>
    a.label.localeCompare(b.label)
  )
  const months = MONTHS.map((label, i) =>
    group(
      label,
      finished.filter((b) => Number(b.date_finished!.slice(5, 7)) === i + 1)
    )
  )
  const bestYear =
    years.filter((y) => y.rated >= 3).sort((a, b) => b.average! - a.average!)[0] ?? null
  const biggestYear = [...years].sort((a, b) => b.pages - a.pages)[0] ?? null

  return {
    genres,
    fiction,
    nonfiction,
    lovedGenre,
    toughGenre,
    authorsByPages,
    lovedAuthors,
    readMoreOf,
    repeatShare,
    oneAndDone: once.size,
    lengths,
    eras,
    pages,
    // About 45 pages an hour; a page is about a twentieth of a millimetre thick.
    hours: Math.round(pages / 45),
    stackMetres: (pages * 0.05) / 1000,
    longestFive: fiveBySize[fiveBySize.length - 1] ?? null,
    shortestFive: fiveBySize[0] ?? null,
    oldestFive,
    lowest,
    dated: finished.length,
    years,
    months,
    bestYear,
    biggestYear,
  }
}

type OtherBook = Pick<PersonalBook, 'id' | 'user_id' | 'title' | 'author' | 'rating' | 'status'> & {
  open_library_id?: string | null
}

export type SharedReader = {
  userId: string
  name: string
  /** Books both have finished. */
  books: PersonalBook[]
  /** Of those, the ones both rated, and how far apart on average (0–4 stars). */
  bothRated: number
  gap: number | null
}
export type Disagreement = {
  book: PersonalBook
  name: string
  mine: number
  theirs: number
}

/** The same books on other members' lists: who overlaps most, and where they split. */
export function sharedShelf(
  mine: PersonalBook[],
  others: OtherBook[],
  names: Map<string, string>
): { readers: SharedReader[]; splits: Disagreement[]; onlyMine: number } {
  const read = mine.filter((b) => b.status === 'read')
  const me = new Set(mine.map((b) => b.user_id))
  const theirs = others.filter(
    (b) => b.status === 'read' && names.has(b.user_id) && !me.has(b.user_id)
  )
  const readers = new Map<string, SharedReader & { gaps: number[] }>()
  const splits: Disagreement[] = []
  let shared = 0

  for (const book of read) {
    const matches = theirs.filter((o) => sameBook(o, book))
    if (matches.length) shared += 1
    const seen = new Set<string>()
    for (const other of matches) {
      if (seen.has(other.user_id)) continue
      seen.add(other.user_id)
      const name = names.get(other.user_id)!
      const entry = readers.get(other.user_id) ?? {
        userId: other.user_id,
        name,
        books: [],
        bothRated: 0,
        gap: null,
        gaps: [],
      }
      entry.books.push(book)
      if (book.rating !== null && other.rating !== null) {
        entry.gaps.push(Math.abs(book.rating - other.rating))
        if (Math.abs(book.rating - other.rating) >= 2) {
          splits.push({ book, name, mine: book.rating, theirs: other.rating })
        }
      }
      readers.set(other.user_id, entry)
    }
  }

  return {
    readers: [...readers.values()]
      .map(({ gaps, ...reader }) => ({ ...reader, bothRated: gaps.length, gap: mean(gaps) }))
      .sort((a, b) => b.books.length - a.books.length || a.name.localeCompare(b.name)),
    splits: splits
      .sort((a, b) => Math.abs(b.mine - b.theirs) - Math.abs(a.mine - a.theirs))
      .slice(0, 6),
    onlyMine: read.length - shared,
  }
}
