// Personals: books a member reads outside the club. Used by both the server
// and the profile screen, so it leans on nothing but the name helpers.
import { nameTokens, sameAuthor } from './names.ts'

export type PersonalBook = {
  id: string
  user_id: string
  title: string
  author: string | null
  cover_url: string | null
  page_count: number | null
  publish_year: number | null
  status: 'reading' | 'read'
  /** Stars out of five. */
  rating: number | null
  date_started: string | null
  date_finished: string | null
  note: string | null
  source: 'manual' | 'goodreads'
  created_at: string
  /** Which book of our catalogue it is; empty when an import couldn't be matched. */
  open_library_id?: string | null
  /** Present once supabase/migrations/add_personal_details.sql has been run. */
  synopsis?: string | null
  genre?: string | null
}

/** What a member can change about one of their personal books. */
export type PersonalBookFields = {
  status: 'reading' | 'read'
  rating: number | null
  date_finished: string | null
  note: string | null
}

export const PERSONAL_SORTS = {
  recent: 'Recently finished',
  rating: 'Highest rated',
  title: 'Title',
  author: 'Author',
} as const
export type PersonalSort = keyof typeof PERSONAL_SORTS

const fileAs = (title: string) => title.replace(/^(the|a|an)\s+/i, '')
// The family name, for filing: "Vonnegut" for "Kurt Vonnegut Jr.".
const surname = (author: string | null) => nameTokens(author ?? '').pop() ?? ''
const byTitle = (a: PersonalBook, b: PersonalBook) =>
  fileAs(a.title).localeCompare(fileAs(b.title), undefined, { sensitivity: 'base' })

/** Reading now first, then the most recently finished; books with no finish date go last. */
function byRecent(a: PersonalBook, b: PersonalBook): number {
  return (
    Number(b.status === 'reading') - Number(a.status === 'reading') ||
    Number(!a.date_finished) - Number(!b.date_finished) ||
    (b.date_finished ?? '').localeCompare(a.date_finished ?? '') ||
    byTitle(a, b)
  )
}

export function sortPersonals(
  books: PersonalBook[],
  sort: PersonalSort = 'recent'
): PersonalBook[] {
  const order: Record<PersonalSort, (a: PersonalBook, b: PersonalBook) => number> = {
    recent: byRecent,
    // Unrated books go last.
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byRecent(a, b),
    title: byTitle,
    author: (a, b) =>
      Number(!a.author) - Number(!b.author) ||
      surname(a.author).localeCompare(surname(b.author), undefined, { sensitivity: 'base' }) ||
      byTitle(a, b),
  }
  return [...books].sort(order[sort])
}

/** What's needed of a club book to tell whether a personal entry is the same reading. */
export type ClubRead = {
  title: string
  author: string | null
  status: string
  date_started: string | null
  created_at: string
}

const plainTitle = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[:(\[].*$/, '') // drop subtitles and series notes
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/^(the|a|an) /, '')
    .trim()

type BookIdentity = { title: string; author: string | null; open_library_id?: string | null }

/**
 * Whether two entries, from anyone's list or the club's, are the same book.
 * People pick different editions, so nothing as narrow as an ISBN is used:
 * the catalogue's id for the *work* settles it when both have one and they
 * agree (which also joins a book to its UK or original title), and otherwise
 * the title and author do, compared loosely (subtitles, accents, name order).
 */
export function sameBook(a: BookIdentity, b: BookIdentity): boolean {
  if (a.open_library_id && a.open_library_id === b.open_library_id) return true
  if (plainTitle(a.title) !== plainTitle(b.title)) return false
  return !a.author || !b.author || sameAuthor(a.author, [b.author])
}

/**
 * Whether a personal entry is really the club's own reading of a book, which
 * belongs in the club's history and not in Personals. Reading it *before* the
 * club picked it up is a separate read and stays; so does anything undated,
 * since there's no telling when it was read.
 */
export function isClubRead(
  book: { title: string; author: string | null; status: string; date: string | null },
  club: ClubRead[]
): boolean {
  const title = plainTitle(book.title)
  return club.some((c) => {
    if (c.status !== 'finished' && c.status !== 'reading') return false
    if (plainTitle(c.title) !== title) return false
    // Two books can share a title; with both authors known they must agree.
    if (book.author && c.author && !sameAuthor(book.author, [c.author])) return false
    if (book.status === 'reading') return c.status === 'reading'
    const began = c.date_started ?? c.created_at.slice(0, 10)
    return book.date !== null && book.date >= began
  })
}

/** Personal books with the club's own readings taken out. */
export function withoutClubReads<T extends PersonalBook>(books: T[], club: ClubRead[]): T[] {
  return books.filter(
    (b) =>
      !isClubRead(
        { title: b.title, author: b.author, status: b.status, date: b.date_finished },
        club
      )
  )
}

export type ReaderTrait = {
  emoji: string
  name: string
  why: string
  /** The books behind it, where there are particular ones to point at. */
  books?: PersonalBook[]
}

export type PersonalStats = {
  /** Finished books only. */
  count: number
  rated: number
  averageRating: number | null
  /** How many books got 1, 2, 3, 4 and 5 stars (half stars round up). */
  ratingCounts: number[]
  /** The books behind each of those counts, best-loved first. */
  ratingBooks: PersonalBook[][]
  pages: number
  averagePages: number | null
  longest: PersonalBook | null
  shortest: PersonalBook | null
  oldest: PersonalBook | null
  newest: PersonalBook | null
  medianYear: number | null
  decades: { label: string; count: number; books: PersonalBook[] }[]
  authors: { name: string; count: number; books: PersonalBook[] }[]
  distinctAuthors: number
  traits: ReaderTrait[]
  insights: string[]
}

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : null

/**
 * What a member's finished personal books say about them as a reader. Built
 * only from the books themselves (length, rating, author, when they were
 * written), never from when they were logged: reading history that was
 * entered late or in bulk would make anything per-year wrong.
 */
export function personalStats(books: PersonalBook[]): PersonalStats {
  const read = books.filter((b) => b.status === 'read')
  const ratings = read.filter((b) => b.rating !== null).map((b) => b.rating as number)
  const byStars = (a: PersonalBook, b: PersonalBook) => (b.rating ?? 0) - (a.rating ?? 0)
  const ratingBooks: PersonalBook[][] = [[], [], [], [], []]
  for (const b of read) {
    if (b.rating !== null) ratingBooks[Math.min(5, Math.max(1, Math.ceil(b.rating))) - 1].push(b)
  }
  const ratingCounts = ratingBooks.map((list) => list.length)
  const averageRating = mean(ratings)

  const sized = read.filter((b) => b.page_count).sort((a, b) => a.page_count! - b.page_count!)
  const pages = sized.reduce((sum, b) => sum + b.page_count!, 0)
  const averagePages = sized.length ? Math.round(pages / sized.length) : null

  const dated = read.filter((b) => b.publish_year).sort((a, b) => a.publish_year! - b.publish_year!)
  const medianYear = dated.length ? dated[Math.floor(dated.length / 2)].publish_year! : null
  const byDecade = new Map<number, PersonalBook[]>()
  for (const b of dated) {
    // Everything before 1900 shares one bar.
    const decade = b.publish_year! < 1900 ? 1890 : Math.floor(b.publish_year! / 10) * 10
    byDecade.set(decade, [...(byDecade.get(decade) ?? []), b])
  }
  const decades = [...byDecade.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([decade, list]) => ({
      label: decade === 1890 ? 'Pre-1900' : `${decade}s`,
      count: list.length,
      books: [...list].sort(byStars),
    }))

  const byAuthor = new Map<string, { name: string; count: number; books: PersonalBook[] }>()
  for (const b of read) {
    const name = b.author?.replace(/\s+/g, ' ').trim()
    if (!name) continue
    const key = name.toLowerCase().replace(/[^a-z]/g, '')
    const entry = byAuthor.get(key) ?? { name, count: 0, books: [] }
    entry.count += 1
    entry.books.push(b)
    byAuthor.set(key, entry)
  }
  const authors = [...byAuthor.values()]
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5)

  const traits: ReaderTrait[] = []
  if (averagePages !== null && sized.length >= 5) {
    if (averagePages >= 430)
      traits.push({
        emoji: '🧱',
        name: 'Doorstop hauler',
        why: `${averagePages} pages on average`,
        books: [...sized].reverse().slice(0, 10),
      })
    else if (averagePages <= 270)
      traits.push({
        emoji: '⚡',
        name: 'Short and sharp',
        why: `${averagePages} pages on average`,
        books: sized.slice(0, 10),
      })
  }
  if (averageRating !== null && ratings.length >= 5) {
    if (averageRating >= 4.2)
      traits.push({
        emoji: '😍',
        name: 'Easy to please',
        why: `${averageRating.toFixed(1)}★ on average`,
      })
    else if (averageRating <= 3.3)
      traits.push({
        emoji: '🧐',
        name: 'Tough crowd',
        why: `${averageRating.toFixed(1)}★ on average`,
      })
    const fives = ratingCounts[4] / ratings.length
    if (fives <= 0.1)
      traits.push({
        emoji: '💎',
        name: 'Five stars are earned',
        why: `only ${ratingCounts[4]} of ${ratings.length} got one`,
        books: ratingBooks[4],
      })
  }
  if (medianYear !== null && dated.length >= 5) {
    if (medianYear < 1975)
      traits.push({
        emoji: '🕰️',
        name: 'Old soul',
        why: `half the shelf predates ${medianYear + 1}`,
      })
    else if (medianYear >= 2015)
      traits.push({
        emoji: '🗞️',
        name: 'New-release chaser',
        why: `half the shelf is from ${medianYear} or later`,
      })
    const span = dated[dated.length - 1].publish_year! - dated[0].publish_year!
    if (span >= 150)
      traits.push({
        emoji: '🧭',
        name: 'Time traveller',
        why: `${span} years between oldest and newest`,
      })
  }
  if (authors[0] && authors[0].count >= 4)
    traits.push({
      emoji: '🔁',
      name: 'Completionist',
      why: `${authors[0].count} by ${authors[0].name}`,
      books: authors[0].books,
    })
  if (read.length >= 10 && byAuthor.size / read.length >= 0.97)
    traits.push({
      emoji: '🦋',
      name: 'Never the same author twice',
      why: `${byAuthor.size} authors in ${read.length} books`,
    })

  const insights: string[] = []
  const rate = (list: PersonalBook[]) =>
    mean(list.filter((b) => b.rating !== null).map((b) => b.rating as number))
  const compare = (
    label: string,
    a: PersonalBook[],
    b: PersonalBook[],
    higher: string,
    lower: string
  ) => {
    const [ra, rb] = [rate(a), rate(b)]
    const enough = (l: PersonalBook[]) => l.filter((x) => x.rating !== null).length >= 5
    if (ra === null || rb === null || !enough(a) || !enough(b) || Math.abs(ra - rb) < 0.3) return
    insights.push(
      `${ra > rb ? higher : lower} (${ra.toFixed(1)}★ against ${rb.toFixed(1)}★ ${label}).`
    )
  }
  compare(
    'for books under 300',
    sized.filter((b) => b.page_count! >= 500),
    sized.filter((b) => b.page_count! < 300),
    'Long books go down better: 500+ pages score higher',
    'Shorter is sweeter: 500+ page books score lower'
  )
  compare(
    'for books since',
    dated.filter((b) => b.publish_year! < 1980),
    dated.filter((b) => b.publish_year! >= 1980),
    'The classics hold up: books from before 1980 score higher',
    'Newer wins: books from before 1980 score lower'
  )
  const favourite = [...byAuthor.values()]
    .filter((a) => a.count >= 3)
    .map((a) => ({
      ...a,
      rating: rate(read.filter((b) => b.author?.replace(/\s+/g, ' ').trim() === a.name)),
    }))
    .filter((a) => a.rating !== null)
    .sort((a, b) => b.rating! - a.rating!)[0]
  if (favourite)
    insights.push(
      `Best-loved regular: ${favourite.name}, ${favourite.rating!.toFixed(1)}★ across ${favourite.count} books.`
    )

  return {
    count: read.length,
    rated: ratings.length,
    averageRating,
    ratingCounts,
    ratingBooks: ratingBooks.map((list) => [...list].sort(byStars)),
    pages,
    averagePages,
    longest: sized[sized.length - 1] ?? null,
    // A page count of 1 is a catalogue slip, not a short book.
    shortest: sized.find((b) => b.page_count! >= 40) ?? null,
    oldest: dated[0] ?? null,
    newest: dated[dated.length - 1] ?? null,
    medianYear,
    decades,
    authors,
    distinctAuthors: byAuthor.size,
    traits,
    insights,
  }
}

/**
 * An imported book our own search couldn't place (or that has no cover), so
 * it's missing the details the others have. Its owner can match it by hand.
 */
export function needsMatch(book: PersonalBook): boolean {
  return !book.cover_url || (book.source === 'goodreads' && !book.open_library_id)
}
