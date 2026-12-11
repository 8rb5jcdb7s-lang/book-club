import Link from 'next/link'
import BookCover from '@/components/BookCover'
import { MAX_FAVORITES, excerpt, type FavoriteBook } from '@/lib/favorites'

// Where the pop-up card sits, so the ones at the edges stay on the screen.
const ALIGN = ['left-0', 'left-0', 'left-1/2 -translate-x-1/2', 'right-0', 'right-0']

/**
 * A member's five favourites. Pointing at one shows it bigger, with why they
 * loved it. On your own profile the whole row opens the chooser.
 */
export default function FavoritesShelf({
  favorites,
  isMe,
}: {
  favorites: FavoriteBook[]
  isMe: boolean
}) {
  if (favorites.length === 0 && !isMe) return null
  const empty = isMe ? MAX_FAVORITES - favorites.length : 0

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">
          <span aria-hidden="true" className="text-rose-500">
            ♥
          </span>{' '}
          Favorites
        </h2>
        {isMe && (
          <Link href="/favorites" className="btn btn-secondary btn-sm">
            {favorites.length ? 'Change' : 'Choose'}
          </Link>
        )}
      </div>
      <ul className="mt-4 grid max-w-xl grid-cols-5 gap-2 sm:gap-4">
        {favorites.map((book, i) => (
          <li key={book.favoriteId} className="group relative">
            <Link
              href={isMe ? '/favorites' : book.href}
              aria-label={`${book.title}${book.author ? ` by ${book.author}` : ''}`}
              className="block transition-transform duration-150 group-hover:-translate-y-1"
            >
              <BookCover
                coverUrl={book.cover_url}
                title={book.title}
                author={book.author}
                className="aspect-[2/3] w-full"
                size="md"
              />
            </Link>
            <div
              role="tooltip"
              className={`pointer-events-none absolute bottom-full z-30 mb-3 hidden w-52 rounded-2xl border-2 border-ink bg-white p-3 shadow-[0_5px_0_0_var(--color-ink)] group-focus-within:block group-hover:block sm:w-60 ${ALIGN[i] ?? 'left-0'}`}
            >
              <BookCover
                coverUrl={book.cover_url}
                title={book.title}
                author={book.author}
                className="mx-auto aspect-[2/3] w-36 sm:w-44"
                size="lg"
              />
              <p className="mt-2 font-serif leading-tight font-semibold text-ink">{book.title}</p>
              {book.author && <p className="text-xs text-stone-500">{book.author}</p>}
              {book.note && (
                <p className="mt-2 border-t-2 border-stone-100 pt-2 text-sm leading-snug text-stone-700">
                  “{excerpt(book.note)}”
                </p>
              )}
            </div>
          </li>
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`}>
            <Link
              href="/favorites"
              aria-label="Choose a favorite"
              className="flex aspect-[2/3] w-full items-center justify-center rounded-lg border-2 border-dashed border-stone-300 text-2xl font-bold text-stone-300 transition-colors hover:border-ink hover:text-ink"
            >
              +
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
