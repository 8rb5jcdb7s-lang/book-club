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

/** Reading now first, then the most recently finished (or added). */
export function sortPersonals(books: PersonalBook[]): PersonalBook[] {
  const when = (b: PersonalBook) => b.date_finished ?? b.created_at.slice(0, 10)
  return [...books].sort(
    (a, b) =>
      Number(b.status === 'reading') - Number(a.status === 'reading') ||
      when(b).localeCompare(when(a)) ||
      a.title.localeCompare(b.title)
  )
}
