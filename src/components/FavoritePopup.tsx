import BookCover from '@/components/BookCover'
import { excerpt, type FavoriteBook } from '@/lib/favorites'

/**
 * The card that appears when a favourite is pointed at: the cover bigger, the
 * title, and the start of why they loved it. Sits inside an element with the
 * `group/fav` class and `relative` positioning.
 */
export default function FavoritePopup({
  book,
  align = 'left-0',
  side = 'above',
}: {
  book: FavoriteBook
  /** Which edge it lines up with, so the ones at the ends stay on the screen. */
  align?: string
  side?: 'above' | 'below'
}) {
  return (
    <span
      role="tooltip"
      className={`pointer-events-none absolute z-30 hidden w-52 rounded-2xl border-2 border-ink bg-white p-3 text-left shadow-[0_5px_0_0_var(--color-ink)] group-focus-within/fav:block group-hover/fav:block sm:w-60 ${
        side === 'above' ? 'bottom-full mb-3' : 'top-full mt-3'
      } ${align}`}
    >
      <BookCover
        coverUrl={book.cover_url}
        title={book.title}
        author={book.author}
        className="mx-auto aspect-[2/3] w-36 sm:w-44"
        size="lg"
      />
      <span className="mt-2 block font-serif leading-tight font-semibold text-ink">
        {book.title}
      </span>
      {book.author && <span className="block text-xs text-stone-500">{book.author}</span>}
      {book.note && (
        <span className="mt-2 block border-t-2 border-stone-100 pt-2 text-sm leading-snug font-normal text-stone-700">
          “{excerpt(book.note)}”
        </span>
      )}
    </span>
  )
}
