'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import BookCover from '@/components/BookCover'
import FavoriteNote from '@/components/FavoriteNote'
import { moveFavorite, toggleFavorite } from '@/lib/actions/favorites'
import { MAX_FAVORITES, type FavoriteBook } from '@/lib/favorites'

export type Candidate = {
  key: string
  kind: 'club' | 'personal'
  id: string
  title: string
  author: string | null
  cover_url: string | null
  /** The member's own score, shown as a nudge towards the ones they rated highest. */
  rating: string | null
}

const targetOf = (key: string) => {
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
  return kind === 'club' ? { bookId: id } : { personalBookId: id }
}

export default function FavoritesPicker({
  favorites,
  candidates,
}: {
  favorites: FavoriteBook[]
  candidates: Candidate[]
}) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const chosen = new Set(favorites.map((f) => f.key))
  const full = favorites.length >= MAX_FAVORITES

  const run = (work: () => Promise<{ error?: string } | undefined>) =>
    startTransition(async () => {
      const result = await work()
      setError(result?.error ?? null)
    })

  const wanted = query.trim().toLowerCase()
  const shown = wanted
    ? candidates.filter((c) => `${c.title} ${c.author ?? ''}`.toLowerCase().includes(wanted))
    : candidates

  return (
    <div className="space-y-8">
      <section className={isPending ? 'opacity-70 transition-opacity' : 'transition-opacity'}>
        <ul className="space-y-3">
          {favorites.map((book, i) => (
            <li key={book.favoriteId} className="card flex gap-4 p-4 sm:p-5">
              <Link href={book.href} className="w-16 shrink-0 self-start sm:w-20">
                <BookCover
                  coverUrl={book.cover_url}
                  title={book.title}
                  author={book.author}
                  className="aspect-[2/3] w-full"
                  size="sm"
                />
              </Link>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0">
                    <span className="block font-serif text-lg leading-tight font-semibold text-ink">
                      {book.title}
                    </span>
                    {book.author && (
                      <span className="block text-sm text-stone-500">{book.author}</span>
                    )}
                  </p>
                  <span className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      aria-label={`Move ${book.title} earlier`}
                      disabled={isPending || i === 0}
                      onClick={() => run(() => moveFavorite(book.favoriteId, -1))}
                      className="btn btn-sm btn-secondary disabled:opacity-30"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${book.title} later`}
                      disabled={isPending || i === favorites.length - 1}
                      onClick={() => run(() => moveFavorite(book.favoriteId, 1))}
                      className="btn btn-sm btn-secondary disabled:opacity-30"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => run(() => toggleFavorite(targetOf(book.key)))}
                      className="btn btn-sm btn-ghost"
                    >
                      Remove
                    </button>
                  </span>
                </div>
                <FavoriteNote favoriteId={book.favoriteId} note={book.note} />
              </div>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="section-title">
            {full ? 'Swap one out to pick another' : 'Pick your favorites'}{' '}
            <span className="title-count">
              {favorites.length} of {MAX_FAVORITES}
            </span>
          </h2>
          {candidates.length > 12 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a book"
              aria-label="Find a book"
              className="input w-full sm:w-56"
            />
          )}
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-stone-500">
            {candidates.length === 0 ? 'No finished books yet.' : 'No book matches that.'}
          </p>
        ) : (
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
            {shown.map((book) => {
              const on = chosen.has(book.key)
              const blocked = full && !on
              return (
                <li key={book.key}>
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={isPending || blocked}
                    onClick={() => run(() => toggleFavorite(targetOf(book.key)))}
                    className={`group relative block w-full text-left transition-transform duration-150 enabled:hover:-translate-y-1 ${blocked ? 'opacity-40' : ''}`}
                  >
                    <BookCover
                      coverUrl={book.cover_url}
                      title={book.title}
                      author={book.author}
                      className={`aspect-[2/3] w-full ${on ? 'rounded-lg ring-4 ring-rose-400' : ''}`}
                      size="md"
                    />
                    <span
                      aria-hidden="true"
                      className={`absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full border-2 border-ink text-base ${
                        on
                          ? 'bg-rose-400 text-white'
                          : 'bg-white text-stone-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                      }`}
                    >
                      {on ? '♥' : '♡'}
                    </span>
                    <span className="mt-1.5 block truncate text-sm font-bold text-ink">
                      {book.title}
                    </span>
                    <span className="block truncate text-xs text-stone-500">
                      {[book.rating, book.author].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
