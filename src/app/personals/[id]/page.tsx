import BackLink from '@/components/BackLink'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import FavoriteButton from '@/components/FavoriteButton'
import FavoriteFans from '@/components/FavoriteFans'
import PersonalActions from '@/components/PersonalActions'
import Synopsis from '@/components/Synopsis'
import { formatDate, todayStr } from '@/lib/dates'
import { amazonUrl, goodreadsUrl } from '@/lib/bookLinks'
import { needsMatch, sameBook, type PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { cleanSynopsis } from '@/lib/synopsis'
import type { Book, Profile } from '@/lib/types'
import type { Favorite } from '@/lib/favorites'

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
  const [{ data: others }, { data: clubBooks }, { data: favoriteRows }] = await Promise.all([
    supabase
      .from('personal_books')
      .select('id, user_id, title, author, status, rating, date_finished, open_library_id')
      .neq('user_id', book.user_id)
      .limit(5000),
    supabase.from('books').select('id, title, author, status, open_library_id'),
    // Missing (null) until the favorites migration has been run.
    supabase.from('favorites').select('*').eq('personal_book_id', book.id),
  ])
  const favorite = ((favoriteRows as Favorite[] | null) ?? []).find(
    (f) => f.user_id === book.user_id
  )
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
    { label: 'Genre', value: book.genre },
    { label: 'Pages', value: book.page_count ? String(book.page_count) : null },
    { label: 'First published', value: book.publish_year ? String(book.publish_year) : null },
    {
      label: book.status === 'reading' ? 'Status' : 'Finished',
      value:
        book.status === 'reading'
          ? 'Reading now'
          : book.date_finished
            ? formatDate(book.date_finished)
            : null,
    },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value))
  const readerName = isMine ? 'You' : (reader?.display_name ?? 'A member')
  // The same row as under a club book's cover: Edit, then where to find it.
  const linkBook = {
    title: book.title,
    author: book.author,
    goodreads_id: book.goodreads_book_id ?? null,
    amazon_asin: null,
  }
  const actions = (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {isMine && favoriteRows && (
        <FavoriteButton target={{ personalBookId: book.id }} favorited={Boolean(favorite)} />
      )}
      {isMine && (
        <Link href={`/personals/${book.id}/edit`} className="btn btn-secondary">
          Edit
        </Link>
      )}
      <a
        href={goodreadsUrl(linkBook)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn bg-[#efe3cc] hover:bg-[#e6d6b8]"
      >
        Goodreads <span aria-hidden="true">↗</span>
      </a>
      <a
        href={amazonUrl(linkBook)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn bg-orange-200 hover:bg-orange-300"
      >
        Amazon <span aria-hidden="true">↗</span>
      </a>
    </div>
  )

  return (
    <div className="space-y-4">
      <BackLink href={`/members/${book.user_id}#personal-${book.id}`}>
        {isMine ? 'Your personals' : `${reader?.display_name ?? 'Their'}’s personals`}
      </BackLink>
      {/* The standard book page, as for a club book: cover with the buttons under it, the book in a card, then sections. */}
      <div className="space-y-10 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:gap-y-10 lg:space-y-0">
        <div className="card flex flex-col gap-6 p-5 sm:flex-row sm:p-6 lg:contents">
          <div className="mx-auto w-40 shrink-0 self-start sm:mx-0 sm:w-44 lg:sticky lg:top-24 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:w-auto lg:space-y-5">
            <BookCover
              coverUrl={book.cover_url}
              title={book.title}
              author={book.author}
              className="aspect-[2/3] w-full"
              size="lg"
            />
            <div className="hidden lg:block">{actions}</div>
          </div>

          <div className="min-w-0 flex-1 space-y-4 lg:col-start-2 lg:rounded-3xl lg:border-2 lg:border-ink lg:bg-white lg:p-6 lg:shadow-[0_5px_0_0_var(--color-ink)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="chip bg-sky-200">Read outside the club</span>
                <h1 className="mt-2 text-3xl leading-tight font-semibold text-stone-900 sm:text-4xl">
                  {book.title}
                </h1>
                {book.author && <p className="mt-1 text-lg text-stone-600">by {book.author}</p>}
              </div>
              {book.rating !== null && (
                <div className="flex flex-col items-center gap-1">
                  <span className="text-2xl leading-none">
                    <Stars value={book.rating} />
                  </span>
                  <span className="text-center text-xs text-stone-500">
                    {isMine ? 'your rating' : `${reader?.display_name ?? 'their'}’s rating`}
                  </span>
                </div>
              )}
            </div>

            {facts.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                {facts.map((fact) => (
                  <div key={fact.label}>
                    <dt className="text-xs font-medium tracking-wide text-stone-400 uppercase">
                      {fact.label}
                    </dt>
                    <dd className="mt-0.5 font-medium text-stone-800">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {synopsis && <Synopsis text={synopsis} />}

            <div className="lg:hidden">{actions}</div>
          </div>
        </div>

        <div className="grid gap-8 lg:col-start-2 xl:grid-cols-2">
          {favorite && (
            <FavoriteFans
              myId={user?.id ?? null}
              fans={[
                {
                  favoriteId: favorite.id,
                  userId: book.user_id,
                  name: reader?.display_name ?? 'A member',
                  avatarUrl: reader?.avatar_url ?? null,
                  note: favorite.note,
                },
              ]}
            />
          )}
          <section>
            <h2 className="section-title mb-3">
              {isMine ? 'Your rating & note' : `What ${reader?.display_name ?? 'they'} thought`}
            </h2>
            <div className="card space-y-4 p-5 sm:p-6">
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
                    {readerName}{' '}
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
                    <p className="mt-0.5 text-lg leading-none">
                      <Stars value={book.rating} />
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-stone-400">Not rated yet</p>
                  )}
                </div>
              </div>
              {book.note && (
                <p className="font-serif leading-relaxed whitespace-pre-line text-stone-800 italic">
                  “{book.note}”
                </p>
              )}
              {isMine && (
                <PersonalActions book={book} today={todayStr()} needsMatch={needsMatch(book)} />
              )}
            </div>
          </section>

          {(alsoRead.length > 0 || clubBook || wanted) && (
            <section>
              <h2 className="section-title mb-3">In the club</h2>
              <ul className="card space-y-2 p-5 text-sm text-stone-700 sm:p-6">
                {alsoRead.map((o) => {
                  const other = members.get(o.user_id)
                  return (
                    <li key={o.id}>
                      <Link
                        href={`/personals/${o.id}`}
                        className="flex items-center gap-3 rounded-xl hover:bg-amber-50"
                      >
                        {other && (
                          <Avatar
                            name={other.display_name}
                            url={other.avatar_url}
                            size={8}
                            showTooltip={false}
                          />
                        )}
                        <span className="min-w-0">
                          <span className="font-bold text-ink">
                            {other?.display_name ?? 'A member'}
                          </span>{' '}
                          {o.status === 'reading'
                            ? 'is reading it too'
                            : o.date_finished
                              ? `read it too, ${formatDate(o.date_finished)}`
                              : 'read it too'}
                        </span>
                        <span className="ml-auto shrink-0">
                          {o.rating !== null ? (
                            <Stars value={o.rating} />
                          ) : (
                            <span className="text-xs text-stone-400">not rated</span>
                          )}
                        </span>
                      </Link>
                    </li>
                  )
                })}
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
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
