import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import PersonalEditor from '@/components/PersonalEditor'
import PersonalRematch from '@/components/PersonalRematch'
import Synopsis from '@/components/Synopsis'
import { formatDate, todayStr } from '@/lib/dates'
import { needsMatch, sameBook, type PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { cleanSynopsis } from '@/lib/synopsis'
import type { Book, Profile } from '@/lib/types'

export const metadata: Metadata = { title: 'Personal read' }

type Row = PersonalBook & { goodreads_book_id?: string | null; open_library_id?: string | null }

function Stars({ value }: { value: number }) {
  return (
    <span className="tracking-tight text-amber-500" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(Math.round(value))}
      <span className="text-stone-300">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  )
}

/** One book a member read outside the club: what it is and what they made of it. */
export default async function PersonalBookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const [
    { data: row },
    { data: profiles },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase.from('personal_books').select('*').eq('id', id).maybeSingle(),
    supabase.from('profiles').select('*'),
    getSessionUser(supabase),
  ])
  const book = row as Row | null
  if (!book) notFound()

  const members = new Map(((profiles as Profile[] | null) ?? []).map((p) => [p.id, p]))
  const reader = members.get(book.user_id)
  const isMine = user?.id === book.user_id

  // Who else has it on their own list, and whether the club has read it too.
  const [{ data: others }, { data: clubBooks }] = await Promise.all([
    supabase
      .from('personal_books')
      .select('id, user_id, title, author, status, rating, date_finished')
      .neq('user_id', book.user_id)
      .limit(5000),
    supabase.from('books').select('id, title, author, status'),
  ])
  const alsoRead = ((others as Row[] | null) ?? []).filter(
    (o) => o.user_id !== book.user_id && sameBook(o, book)
  )
  const clubBook = ((clubBooks as Book[] | null) ?? []).find(
    (c) => c.status !== 'queued' && sameBook(c, book)
  )
  const wanted = ((clubBooks as Book[] | null) ?? []).find(
    (c) => c.status === 'queued' && sameBook(c, book)
  )

  const synopsis = cleanSynopsis(book.synopsis ?? null)
  const facts = [
    book.genre,
    book.page_count ? `${book.page_count} pages` : null,
    book.publish_year ? `First published ${book.publish_year}` : null,
  ].filter(Boolean) as string[]
  const goodreads = book.goodreads_book_id
    ? `https://www.goodreads.com/book/show/${encodeURIComponent(book.goodreads_book_id)}`
    : `https://www.goodreads.com/search?${new URLSearchParams({ q: book.title, search_type: 'books', 'search[field]': 'title' })}`

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href={`/members/${book.user_id}#personals`}
        className="text-sm font-bold text-stone-500 hover:text-ink"
      >
        ← {isMine ? 'Your personals' : `${reader?.display_name ?? 'Their'}’s personals`}
      </Link>

      <div className="grid gap-6 sm:grid-cols-[14rem_1fr] sm:gap-8">
        <BookCover
          coverUrl={book.cover_url}
          title={book.title}
          author={book.author}
          className="mx-auto aspect-[2/3] w-44 sm:w-full"
          size="lg"
        />

        <div className="min-w-0 space-y-5">
          <div>
            <p className="eyebrow">Read outside the club</p>
            <h1 className="page-title">{book.title}</h1>
            {book.author && <p className="mt-1 text-lg text-stone-600">by {book.author}</p>}
            {facts.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {facts.map((fact) => (
                  <li key={fact} className="chip px-2.5 py-1 text-xs">
                    {fact}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card space-y-2 p-4">
            <div className="flex items-center gap-3">
              {reader && (
                <Avatar
                  name={reader.display_name}
                  url={reader.avatar_url}
                  size={10}
                  showTooltip={false}
                />
              )}
              <div className="min-w-0 text-sm">
                <p className="font-extrabold text-ink">
                  {isMine ? 'You' : (reader?.display_name ?? 'A member')}{' '}
                  <span className="font-bold text-stone-500">
                    {book.status === 'reading'
                      ? isMine
                        ? 'are reading this'
                        : 'is reading this'
                      : book.date_finished
                        ? `finished it ${formatDate(book.date_finished)}`
                        : 'read this'}
                  </span>
                </p>
                {book.rating !== null ? (
                  <p className="text-lg leading-none">
                    <Stars value={book.rating} />
                  </p>
                ) : (
                  book.status === 'read' && <p className="text-xs text-stone-400">Not rated</p>
                )}
              </div>
            </div>
            {book.note && (
              <p className="font-serif leading-relaxed whitespace-pre-line text-stone-800 italic">
                “{book.note}”
              </p>
            )}
          </div>
          {isMine && (
            <div className="space-y-3">
              <PersonalEditor book={book} today={todayStr()} />
              <PersonalRematch id={book.id} title={book.title} needsMatch={needsMatch(book)} />
            </div>
          )}

          {synopsis && <Synopsis text={synopsis} />}

          {(alsoRead.length > 0 || clubBook || wanted) && (
            <div className="space-y-2">
              <p className="label">In the club</p>
              <ul className="space-y-1.5 text-sm text-stone-700">
                {alsoRead.map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/personals/${o.id}`}
                      className="font-bold text-ink hover:underline"
                    >
                      {members.get(o.user_id)?.display_name ?? 'A member'}
                    </Link>{' '}
                    {o.status === 'reading' ? 'is reading it too' : 'read it too'}
                    {o.rating !== null && (
                      <>
                        {' '}
                        · <Stars value={o.rating} />
                      </>
                    )}
                  </li>
                ))}
                {clubBook && (
                  <li>
                    The club read it together:{' '}
                    <Link
                      href={`/books/${clubBook.id}`}
                      className="font-bold text-accent hover:underline"
                    >
                      see the club’s page
                    </Link>
                  </li>
                )}
                {wanted && (
                  <li>
                    It’s on the Want to Read list:{' '}
                    <Link
                      href={`/books/${wanted.id}`}
                      className="font-bold text-accent hover:underline"
                    >
                      go and upvote it
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          )}

          <p className="text-sm">
            <a
              href={goodreads}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-accent hover:underline"
            >
              See it on Goodreads ↗
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
