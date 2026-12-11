import BackLink from '@/components/BackLink'
import FavoriteButton from '@/components/FavoriteButton'
import FavoriteFans from '@/components/FavoriteFans'
import type { Favorite } from '@/lib/favorites'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { formatDate, todayStr } from '@/lib/dates'
import { daysTaken, daysToFinish, historicalPace } from '@/lib/pace'
import { amazonUrl, goodreadsUrl } from '@/lib/bookLinks'
import { pickQueue } from '@/lib/picks'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import FinishLogger from '@/components/FinishLogger'
import NotesList from '@/components/NotesList'
import Synopsis from '@/components/Synopsis'
import { cleanSynopsis } from '@/lib/synopsis'
import {
  groupReplies,
  summarizeReactions,
  type CommentRow,
  type ReactionRow,
} from '@/lib/reactions'
import PickerSelect from '@/components/PickerSelect'
import QuoteList from '@/components/QuoteList'
import RatingInput from '@/components/RatingInput'
import ScoreBadge from '@/components/ScoreBadge'
import StartReadingButton from '@/components/StartReadingButton'
import VoteButton from '@/components/VoteButton'

export const metadata: Metadata = { title: 'Book' }

const STATUS_LABELS = {
  reading: { label: 'Reading now', className: 'bg-amber-200' },
  finished: { label: 'Finished', className: 'bg-emerald-200' },
  queued: { label: 'Want to read', className: 'bg-stone-200' },
} as const

export default async function BookDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [
    {
      data: { user },
    },
    { data: book },
    { data: ratingsNotes },
    { data: quotes },
    { data: members },
    { data: finishes },
    { data: reactionRows },
    { data: commentRows },
    { data: shelf },
    { data: favoriteRows },
  ] = await Promise.all([
    getSessionUser(supabase),
    supabase
      .from('books')
      .select('*, picker:profiles!picked_by(display_name, avatar_url)')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('ratings_notes')
      .select('*, profile:profiles!user_id(display_name, avatar_url)')
      .eq('book_id', id)
      .order('created_at', { ascending: true }),
    supabase
      .from('quotes')
      .select('*, profile:profiles!user_id(display_name)')
      .eq('book_id', id)
      .order('created_at', { ascending: true }),
    supabase.from('profiles').select('*').order('display_name'),
    supabase
      .from('book_finishes')
      .select('user_id, finished_at')
      .eq('book_id', id)
      .order('finished_at', { ascending: true }),
    // Missing (null) until the reactions migration has been run.
    supabase.from('reactions').select('note_id, quote_id, user_id, emoji'),
    // Likewise for the replies (comments) migration.
    supabase.from('comments').select('id, note_id, quote_id, user_id, body, created_at'),
    // The finished shelf in History's order, for the previous/next links.
    supabase
      .from('books')
      .select('id, title')
      .eq('status', 'finished')
      .order('date_finished', { ascending: false, nullsFirst: false }),
    // Missing (null) until the favorites migration has been run.
    supabase.from('favorites').select('*').eq('book_id', id),
  ])

  if (!book) notFound()
  const fanRows = favoriteRows as Favorite[] | null

  // Only needed to suggest a picker when starting a book from the list.
  let suggestedPickerId: string | null = null
  // Thumbs-up votes, for a book still on the Want to Read list. Null until
  // the votes table exists, in which case the button is left out.
  let voterIds: string[] | null = null
  if (book.status === 'queued') {
    const [{ data: pickedBooks }, { data: votes, error: votesError }] = await Promise.all([
      supabase
        .from('books')
        .select('id, title, status, picked_by, date_started, date_finished, created_at')
        .in('status', ['reading', 'finished']),
      supabase.from('book_votes').select('user_id').eq('book_id', book.id),
    ])
    if (!votesError) voterIds = (votes ?? []).map((v) => v.user_id as string)
    suggestedPickerId = pickQueue(pickedBooks ?? [], members ?? [])[0]?.profile.id ?? null
  }

  const shelfIndex = (shelf ?? []).findIndex((b) => b.id === book.id)
  const newer = shelfIndex > 0 ? shelf![shelfIndex - 1] : null
  const older = shelfIndex >= 0 && shelfIndex < shelf!.length - 1 ? shelf![shelfIndex + 1] : null

  const days = daysTaken(book)
  const pace = historicalPace(book)

  const notes = ratingsNotes ?? []
  // Tidied on the way out too, so older saved synopses lose their link lists.
  const synopsis = cleanSynopsis(book.synopsis)
  const memberNames = new Map((members ?? []).map((m) => [m.id, m.display_name]))
  const reactions = reactionRows as ReactionRow[] | null
  const noteReactions =
    reactions && summarizeReactions(reactions, 'note_id', user?.id ?? null, memberNames)
  const quoteReactions =
    reactions && summarizeReactions(reactions, 'quote_id', user?.id ?? null, memberNames)
  const people = new Map((members ?? []).map((m) => [m.id, m]))
  const comments = commentRows as CommentRow[] | null
  const noteReplies = comments && groupReplies(comments, 'note_id', people)
  const quoteReplies = comments && groupReplies(comments, 'quote_id', people)
  const myRating = notes.find((rn) => rn.user_id === user?.id) ?? null
  const rated = notes.filter((rn) => rn.rating !== null)
  const dnfCount = notes.filter((rn) => rn.did_not_finish).length
  const averageRating = rated.length
    ? rated.reduce((sum, rn) => sum + (rn.rating ?? 0), 0) / rated.length
    : null

  // While the club is still reading, keep other people's written thoughts
  // tucked away from anyone who hasn't finished (or given up on) the book.
  const iAmDone =
    (finishes ?? []).some((f) => f.user_id === user?.id) ||
    myRating?.rating != null ||
    Boolean(myRating?.did_not_finish)
  const hideSpoilers = book.status === 'reading' && !iAmDone

  const status = STATUS_LABELS[book.status as keyof typeof STATUS_LABELS]
  const facts: { label: string; value: React.ReactNode }[] = []
  if (book.page_count) facts.push({ label: 'Pages', value: book.page_count })
  if (book.genre) facts.push({ label: 'Genre', value: book.genre })
  facts.push({
    label: book.status === 'queued' ? 'Suggested by' : 'Picked by',
    value: (
      <PickerSelect
        bookId={book.id}
        pickedBy={book.picked_by}
        members={members ?? []}
        // A suggestion always belongs to whoever added it to the list.
        locked={book.status === 'queued' && Boolean(book.picked_by)}
      />
    ),
  })
  if (book.date_started) facts.push({ label: 'Started', value: formatDate(book.date_started) })
  if (book.date_finished) facts.push({ label: 'Finished', value: formatDate(book.date_finished) })
  if (finishes && finishes.length > 0) {
    const nameOf = new Map((members ?? []).map((m) => [m.id, m.display_name]))
    facts.push({
      label: 'Finish order',
      value: finishes
        .map((f) => {
          const took = daysToFinish(book.date_started, f.finished_at)
          return `${nameOf.get(f.user_id) ?? 'Unknown'}${took !== null ? ` (${took}d)` : ''}`
        })
        .join(' → '),
    })
  }
  if (days && pace) {
    facts.push({
      label: 'Read in',
      value: `${days} ${days === 1 ? 'day' : 'days'} · ${pace.toFixed(1)} pg/day`,
    })
  }

  // Shown inside the book's card on phones, and in the pinned side column on
  // wide screens.
  const everyone = (members ?? []).length > 0 && book.status !== 'queued' && (
    <div>
      <p className="text-xs font-medium tracking-wide text-stone-400 uppercase">
        Everyone&apos;s rating
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-2">
        {(members ?? []).map((member) => {
          const theirs = notes.find((rn) => rn.user_id === member.id)
          return (
            <li
              key={member.id}
              className="flex items-center gap-2 rounded-full border-2 border-ink bg-white py-1 pr-2 pl-1"
            >
              <Avatar
                name={member.display_name}
                url={member.avatar_url}
                profileId={member.id}
                size={7}
                showTooltip={false}
              />
              <span className="max-w-28 truncate text-sm font-bold text-ink">
                {member.display_name}
              </span>
              {theirs?.rating != null ? (
                <ScoreBadge rating={theirs.rating} size="sm" decimals={0} />
              ) : theirs?.did_not_finish ? (
                <span className="chip bg-stone-200 px-2 text-[11px]">DNF</span>
              ) : (
                <span className="px-1.5 text-xs font-bold text-stone-400">not yet</span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
  const actions = (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {voterIds && (
        <VoteButton
          bookId={book.id}
          voted={Boolean(user && voterIds.includes(user.id))}
          own={Boolean(user && book.picked_by === user.id)}
          voterNames={voterIds.map(
            (id) => (members ?? []).find((m) => m.id === id)?.display_name ?? 'Someone'
          )}
          size="md"
        />
      )}
      {book.status === 'queued' && (
        <StartReadingButton
          bookId={book.id}
          members={members ?? []}
          suggestedPickerId={suggestedPickerId}
          className="btn btn-primary"
        />
      )}
      {fanRows && user && book.status !== 'queued' && (
        <FavoriteButton
          target={{ bookId: book.id }}
          favorited={fanRows.some((f) => f.user_id === user.id)}
        />
      )}
      <Link href={`/books/${book.id}/edit`} className="btn btn-secondary">
        Edit
      </Link>
      <a
        href={goodreadsUrl(book)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn bg-[#efe3cc] hover:bg-[#e6d6b8]"
      >
        Goodreads <span aria-hidden="true">↗</span>
      </a>
      <a
        href={amazonUrl(book)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn bg-orange-200 hover:bg-orange-300"
      >
        Amazon <span aria-hidden="true">↗</span>
      </a>
    </div>
  )

  // The way back to the list this book lives on.
  const home =
    book.status === 'finished'
      ? { href: '/books', label: 'History' }
      : book.status === 'queued'
        ? { href: '/want-to-read', label: 'Want to Read' }
        : { href: '/', label: 'Home' }

  return (
    <div className="space-y-4">
      <BackLink href={home.href}>{home.label}</BackLink>
      <div className="space-y-10 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-x-8 lg:gap-y-10 lg:space-y-0">
        <div className="card flex flex-col gap-6 p-5 sm:flex-row sm:p-6 lg:contents">
          {/* Wide screens: the cover, ratings and buttons stay put while the rest scrolls. */}
          <div className="mx-auto w-40 shrink-0 self-start sm:mx-0 sm:w-44 lg:sticky lg:top-24 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:w-auto lg:space-y-5">
            <BookCover
              coverUrl={book.cover_url}
              title={book.title}
              author={book.author}
              className="aspect-[2/3] w-full"
              size="lg"
              transitionName={`cover-${book.id}`}
            />
            <div className="hidden space-y-4 lg:block">
              {everyone}
              {actions}
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-4 lg:col-start-2 lg:rounded-3xl lg:border-2 lg:border-ink lg:bg-white lg:p-6 lg:shadow-[0_5px_0_0_var(--color-ink)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <span className={`chip ${status.className}`}>{status.label}</span>
                <h1 className="mt-2 text-3xl leading-tight font-semibold text-stone-900 sm:text-4xl">
                  {book.title}
                </h1>
                {book.author && <p className="mt-1 text-lg text-stone-600">by {book.author}</p>}
              </div>
              {averageRating !== null && (
                <div className="flex flex-col items-center gap-1">
                  <ScoreBadge
                    rating={averageRating}
                    size="lg"
                    breakdown={rated.map((rn) => ({
                      name: rn.profile?.display_name ?? 'Unknown',
                      rating: rn.rating as number,
                    }))}
                  />
                  <span className="text-center text-xs text-stone-500">
                    avg of {rated.length} {rated.length === 1 ? 'rating' : 'ratings'}
                    {dnfCount > 0 && <span className="block">{dnfCount} did not finish</span>}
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

            <div className="lg:hidden">{everyone}</div>

            {synopsis && <Synopsis text={synopsis} />}

            <div className="lg:hidden">{actions}</div>
          </div>
        </div>

        <div className="grid gap-8 lg:col-start-2 xl:grid-cols-2">
          {fanRows && (
            <FavoriteFans
              myId={user?.id ?? null}
              fans={fanRows.map((f) => {
                const fan = (members ?? []).find((m) => m.id === f.user_id)
                return {
                  favoriteId: f.id,
                  userId: f.user_id,
                  name: fan?.display_name ?? 'A member',
                  avatarUrl: fan?.avatar_url ?? null,
                  note: f.note,
                }
              })}
            />
          )}
          <section id="rate" className="scroll-mt-24">
            <h2 className="section-title mb-3">Your rating &amp; notes</h2>
            {book.status === 'reading' && (
              <p className="mb-3 text-sm text-stone-600">
                Finished early? Rate it and write your thoughts while it&apos;s fresh. Everything
                stays with the book when it moves to History, and you can change it any time.
              </p>
            )}
            {book.status === 'finished' && user && (
              <FinishLogger
                bookId={book.id}
                finishedOn={(() => {
                  const mine = (finishes ?? []).find((f) => f.user_id === user.id)
                  return mine ? todayStr(new Date(mine.finished_at)) : null
                })()}
                today={todayStr()}
                earliest={book.date_started}
              />
            )}
            <RatingInput
              bookId={book.id}
              initialRating={myRating?.rating ?? null}
              initialNotes={myRating?.notes ?? null}
              initialDidNotFinish={Boolean(myRating?.did_not_finish)}
            />
          </section>
          <section>
            <h2 className="section-title mb-3">What everyone thought</h2>
            <NotesList
              ratingsNotes={notes}
              currentUserId={user?.id ?? null}
              hideSpoilers={hideSpoilers}
              reactions={noteReactions}
              replies={noteReplies}
            />
          </section>
        </div>

        <section className="lg:col-start-2">
          <h2 className="section-title mb-3">Favorite quotes</h2>
          <QuoteList
            bookId={book.id}
            quotes={quotes ?? []}
            currentUserId={user?.id ?? ''}
            reactions={quoteReactions}
            replies={quoteReplies}
          />
        </section>

        {(newer || older) && (
          <nav
            aria-label="More from History"
            className="flex items-stretch justify-between gap-3 lg:col-start-2"
          >
            {newer ? (
              <Link href={`/books/${newer.id}`} className="btn btn-secondary min-w-0 max-w-[48%]">
                <span aria-hidden="true">←</span>
                <span className="truncate">{newer.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {older && (
              <Link href={`/books/${older.id}`} className="btn btn-secondary min-w-0 max-w-[48%]">
                <span className="truncate">{older.title}</span>
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  )
}
