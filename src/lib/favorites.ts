// Favourites: up to five books a member loves most, from the club's list or
// their own Personals, each with a few words on why.

export const MAX_FAVORITES = 5
export const FAVORITE_NOTE_MAX = 600

export type Favorite = {
  id: string
  user_id: string
  book_id: string | null
  personal_book_id: string | null
  note: string | null
  position: number
  created_at: string
}

type Listed = { id: string; title: string; author: string | null; cover_url: string | null }

/** A favourite with the book it points at. */
export type FavoriteBook = {
  favoriteId: string
  userId: string
  /** `club:<id>` or `personal:<id>`. */
  key: string
  href: string
  title: string
  author: string | null
  cover_url: string | null
  note: string | null
}

export const favoriteKey = (f: Pick<Favorite, 'book_id' | 'personal_book_id'>) =>
  f.book_id ? `club:${f.book_id}` : `personal:${f.personal_book_id}`

/** In the member's own order; a favourite whose book has gone is left out. */
export function resolveFavorites(
  favorites: Favorite[],
  clubBooks: Listed[],
  personalBooks: Listed[]
): FavoriteBook[] {
  const club = new Map(clubBooks.map((b) => [b.id, b]))
  const personal = new Map(personalBooks.map((b) => [b.id, b]))
  return [...favorites]
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
    .flatMap((f) => {
      const book = f.book_id ? club.get(f.book_id) : personal.get(f.personal_book_id ?? '')
      if (!book) return []
      return [
        {
          favoriteId: f.id,
          userId: f.user_id,
          key: favoriteKey(f),
          href: f.book_id ? `/books/${book.id}` : `/personals/${book.id}`,
          title: book.title,
          author: book.author,
          cover_url: book.cover_url,
          note: f.note?.trim() || null,
        },
      ]
    })
}

/** The start of a long note, cut at a word, for the hover card. */
export function excerpt(text: string | null | undefined, max = 180): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const atWord = cut.lastIndexOf(' ')
  return `${(atWord > max * 0.6 ? cut.slice(0, atWord) : cut).replace(/[\s,;:.!?–—-]+$/, '')}…`
}
