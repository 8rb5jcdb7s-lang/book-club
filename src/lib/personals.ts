// Personals: books a member reads outside the club. Kept free of imports so
// both the server and the profile screen can use it.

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
const surname = (author: string | null) => author?.trim().split(/\s+/).pop() ?? ''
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
  const last = surname(book.author).toLowerCase()
  return club.some((c) => {
    if (c.status !== 'finished' && c.status !== 'reading') return false
    if (plainTitle(c.title) !== title) return false
    // Two books can share a title; with both authors known they must agree.
    if (last && c.author && !c.author.toLowerCase().includes(last)) return false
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
