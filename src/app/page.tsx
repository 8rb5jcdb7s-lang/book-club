import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { pickQueue, recentPicks } from '@/lib/picks'
import { topRated } from '@/lib/stats'
import BookCover from '@/components/BookCover'
import NowReadingCard, { type Finisher } from '@/components/NowReadingCard'
import PickTrackerCard from '@/components/PickTrackerCard'
import PodiumCard from '@/components/PodiumCard'

export default async function DashboardPage() {
  const supabase = await createClient()

  const [
    { data: book },
    { data: pickedBooks },
    { data: profiles },
    { data: queued },
    { data: allRatings, error: ratingsError },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase
      .from('books')
      .select('*, picker:profiles!picked_by(display_name, avatar_url)')
      .eq('status', 'reading')
      .maybeSingle(),
    supabase
      .from('books')
      .select('id, title, author, cover_url, status, picked_by, date_started, date_finished, created_at')
      .in('status', ['reading', 'finished']),
    supabase.from('profiles').select('*').order('display_name'),
    supabase
      .from('books')
      .select('id, title, author, cover_url')
      .eq('status', 'queued')
      .order('created_at', { ascending: false }),
    supabase.from('ratings_notes').select('book_id, user_id, rating, did_not_finish'),
    getSessionUser(supabase),
  ])

  // One more round of queries, all at once.
  const [{ data: finishRows }, { data: votes }, { data: lastFinished }] = await Promise.all([
    book
      ? supabase
          .from('book_finishes')
          .select('user_id, finished_at, profile:profiles!user_id(display_name, avatar_url)')
          .eq('book_id', book.id)
      : Promise.resolve({ data: null }),
    // The home strip shows the most-wanted books first (newest breaks a tie).
    supabase.from('book_votes').select('book_id'),
    supabase
      .from('books')
      .select('id, title')
      .eq('status', 'finished')
      .order('date_finished', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle(),
  ])
  const finishers = (finishRows as unknown as Finisher[] | null) ?? []
  const voteCount = new Map<string, number>()
  for (const v of votes ?? []) voteCount.set(v.book_id, (voteCount.get(v.book_id) ?? 0) + 1)
  const queuedBooks = [...(queued ?? [])].sort(
    (a, b) => (voteCount.get(b.id) ?? 0) - (voteCount.get(a.id) ?? 0)
  )
  // Members can rate the current book as soon as they've read it.
  const myCurrentRating =
    book && user
      ? ((allRatings ?? []).find((r) => r.book_id === book.id && r.user_id === user.id) ?? null)
      : null
  const podium = topRated(pickedBooks ?? [], allRatings ?? [])

  // Nudge: has this member rated the book the club finished most recently?
  let unratedBook: { id: string; title: string } | null = null
  // Only when the ratings actually loaded: a failed lookup must not look like "not rated".
  if (user && lastFinished && !ratingsError && allRatings) {
    const myRating = (allRatings ?? []).find(
      (r) => r.book_id === lastFinished.id && r.user_id === user.id
    )
    if (!myRating || (myRating.rating === null && !myRating.did_not_finish)) {
      unratedBook = lastFinished
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="min-w-0 space-y-6 lg:col-span-2">
        {unratedBook && (
          <Link
            href={`/books/${unratedBook.id}`}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border-2 border-ink bg-amber-100 px-5 py-3 text-sm shadow-[0_3px_0_0_var(--color-ink)] transition-colors hover:bg-amber-200"
          >
            <span className="text-amber-950">
              You haven&apos;t rated <span className="font-semibold">{unratedBook.title}</span> yet.
            </span>
            <span className="font-semibold text-accent">Rate it →</span>
          </Link>
        )}
        <NowReadingCard
          book={book}
          finishers={finishers}
          members={profiles ?? []}
          currentUserId={user?.id ?? null}
          myRating={myCurrentRating}
          hasQueuedBooks={queuedBooks.length > 0}
        />
<PickTrackerCard
          queue={pickQueue(pickedBooks ?? [], profiles ?? [])}
          recent={recentPicks(pickedBooks ?? [])}
        />
      </div>

      <div className="min-w-0 space-y-6">
<PodiumCard entries={podium} />

        <div className="card p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Want to read</p>
            <Link href="/want-to-read" className="btn btn-ghost btn-sm -mr-2">
              {queuedBooks.length > 0 ? `See all ${queuedBooks.length}` : 'Open list'}
            </Link>
          </div>
          {queuedBooks.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">
              Nothing queued up yet. Add books you&apos;d like the club to read.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {queuedBooks.slice(0, 4).map((b) => (
                <Link
                  key={b.id}
                  href={`/books/${b.id}`}
                  title={b.title}
                  className="transition-transform hover:-translate-y-0.5"
                >
                  <BookCover
                    coverUrl={b.cover_url}
                    title={b.title}
                    author={b.author}
                    className="aspect-[2/3] w-full"
                  />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
