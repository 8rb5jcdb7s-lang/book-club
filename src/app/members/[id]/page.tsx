import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Avatar from '@/components/Avatar'
import BookCover from '@/components/BookCover'
import CountUp from '@/components/CountUp'
import ScoreBadge from '@/components/ScoreBadge'
import { formatDate, todayStr } from '@/lib/dates'
import { finishSummaries } from '@/lib/stats'
import type { Book, BookFinish, Profile, Quote, RatingNote } from '@/lib/types'

export const metadata: Metadata = { title: 'Member' }

function average(values: number[]): number | null {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null
}

/** A one-line read on how someone scores, next to the rest of the club. */
function criticLabel(gap: number): { title: string; detail: string } {
  const by = `${Math.abs(gap).toFixed(1)} ${Math.abs(gap).toFixed(1) === '1.0' ? 'point' : 'points'}`
  if (gap <= -1) return { title: 'Tough critic', detail: `Scores ${by} below everyone else` }
  if (gap <= -0.4) return { title: 'Hard to impress', detail: `Scores ${by} below everyone else` }
  if (gap >= 1) return { title: 'Soft touch', detail: `Scores ${by} above everyone else` }
  if (gap >= 0.4) return { title: 'Easily pleased', detail: `Scores ${by} above everyone else` }
  return { title: 'Voice of the club', detail: 'Scores right in line with everyone else' }
}

export default async function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const [
    { data: profiles },
    { data: books },
    { data: ratingsNotes },
    { data: quotes },
    { data: finishes },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase.from('profiles').select('*'),
    supabase.from('books').select('*'),
    supabase.from('ratings_notes').select('*'),
    supabase.from('quotes').select('*'),
    supabase.from('book_finishes').select('*'),
    supabase.auth.getUser(),
  ])

  const members = (profiles as Profile[] | null) ?? []
  const member = members.find((p) => p.id === id)
  if (!member) notFound()

  const allBooks = (books as Book[] | null) ?? []
  const bookById = new Map(allBooks.map((b) => [b.id, b]))
  const read = allBooks.filter((b) => b.status === 'finished')
  const current = allBooks.find((b) => b.status === 'reading') ?? null
  const allRatings = ((ratingsNotes as RatingNote[] | null) ?? []).filter((r) => bookById.has(r.book_id))
  const allFinishes = (finishes as BookFinish[] | null) ?? []
  const isMe = user?.id === member.id
  const firstName = member.display_name

  // --- Their ratings, best first --------------------------------------------
  const scored = allRatings.filter(
    (r): r is RatingNote & { rating: number } => r.user_id === member.id && r.rating !== null
  )
  const othersOn = (bookId: string) =>
    allRatings
      .filter((r) => r.book_id === bookId && r.user_id !== member.id && r.rating !== null)
      .map((r) => r.rating as number)
  const ranked = scored
    .map((r) => ({ rating: r.rating, book: bookById.get(r.book_id)!, others: average(othersOn(r.book_id)) }))
    .sort((a, b) => b.rating - a.rating || a.book.title.localeCompare(b.book.title))
  const unfinished = allRatings
    .filter((r) => r.user_id === member.id && r.rating === null && r.did_not_finish)
    .map((r) => bookById.get(r.book_id)!)
  const averageGiven = average(ranked.map((r) => r.rating))

  // How they score next to everyone else, on the books both have rated.
  const compared = ranked.filter((r) => r.others !== null)
  const criticGap =
    compared.length >= 2
      ? average(compared.map((r) => r.rating))! - average(compared.map((r) => r.others!))!
      : null

  // The book where they broke furthest from the rest of the club.
  const hotTake = [...compared].sort(
    (a, b) => Math.abs(b.rating - b.others!) - Math.abs(a.rating - a.others!)
  )[0]
  const hasHotTake = hotTake && Math.abs(hotTake.rating - hotTake.others!) >= 1.5

  // --- Their picks -----------------------------------------------------------
  const picks = allBooks
    .filter((b) => b.picked_by === member.id && b.status !== 'queued')
    .sort((a, b) => (b.date_started ?? b.created_at).localeCompare(a.date_started ?? a.created_at))
    .map((book) => ({
      book,
      average: average(
        allRatings.filter((r) => r.book_id === book.id && r.rating !== null).map((r) => r.rating as number)
      ),
    }))
  const pickScores = picks.filter((p) => p.average !== null).map((p) => p.average as number)
  const averagePick = average(pickScores)
  const suggestions = allBooks.filter((b) => b.picked_by === member.id && b.status === 'queued')

  // --- Taste: who they agree and disagree with most ---------------------------
  const mine = new Map(scored.map((r) => [r.book_id, r.rating]))
  const taste = members
    .filter((p) => p.id !== member.id)
    .map((other) => {
      const gaps = allRatings
        .filter((r) => r.user_id === other.id && r.rating !== null && mine.has(r.book_id))
        .map((r) => Math.abs((r.rating as number) - mine.get(r.book_id)!))
      return { other, shared: gaps.length, gap: average(gaps) }
    })
    .filter((t): t is { other: Profile; shared: number; gap: number } => t.gap !== null && t.shared >= 2)
    .sort((a, b) => a.gap - b.gap)
  const twin = taste[0] ?? null
  const opposite = taste.length > 1 ? taste[taste.length - 1] : null

  // --- Genres they rate highest ----------------------------------------------
  const byGenre = new Map<string, number[]>()
  for (const r of ranked) {
    if (!r.book.genre) continue
    byGenre.set(r.book.genre, [...(byGenre.get(r.book.genre) ?? []), r.rating])
  }
  const favoriteGenre = [...byGenre.entries()]
    .filter(([, scores]) => scores.length >= 2)
    .map(([genre, scores]) => ({ genre, average: average(scores)!, count: scores.length }))
    .sort((a, b) => b.average - a.average)[0]

  // --- The race ---------------------------------------------------------------
  const race = finishSummaries(read, allFinishes, members).find((r) => r.profile.id === member.id)
  const currentFinish = current
    ? allFinishes.find((f) => f.book_id === current.id && f.user_id === member.id)
    : null

  const memberQuotes = ((quotes as Quote[] | null) ?? [])
    .filter((q) => q.user_id === member.id && bookById.has(q.book_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const critic = criticGap !== null ? criticLabel(criticGap) : null
  const tiles: { label: string; value: number; decimals: number }[] = [
    { label: ranked.length === 1 ? 'book rated' : 'books rated', value: ranked.length, decimals: 0 },
    ...(averageGiven !== null ? [{ label: 'average score given', value: averageGiven, decimals: 1 }] : []),
    { label: picks.length === 1 ? 'pick' : 'picks', value: picks.length, decimals: 0 },
    ...(averagePick !== null ? [{ label: 'club average for their picks', value: averagePick, decimals: 1 }] : []),
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Who they are */}
      <section className="card overflow-hidden">
        <div className="h-20 border-b-2 border-ink bg-sun sm:h-24" />
        <div className="px-5 pb-5 sm:px-7 sm:pb-6">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3 sm:-mt-14">
            <Avatar name={member.display_name} url={member.avatar_url} size={28} showTooltip={false} sticker />
            {isMe && (
              <Link href="/profile" className="btn btn-secondary btn-sm">
                Edit profile &amp; settings
              </Link>
            )}
          </div>
          <h1 className="page-title mt-3 break-words">{member.display_name}</h1>
          {member.bio ? (
            <p className="mt-1.5 max-w-prose text-lg leading-snug text-stone-700">{member.bio}</p>
          ) : (
            isMe && (
              <p className="mt-1.5 text-sm text-stone-500">
                No bio yet.{' '}
                <Link href="/profile" className="font-bold text-accent hover:underline">
                  Add a sentence about yourself
                </Link>
                .
              </p>
            )
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="chip bg-white">In the club since {formatDate(member.created_at.slice(0, 10))}</span>
            {critic && <span className="chip bg-amber-100">{critic.title}</span>}
            {favoriteGenre && <span className="chip bg-sky-100">Loves {favoriteGenre.genre}</span>}
            {race && race.firsts > 0 && (
              <span className="chip bg-emerald-100">
                First to finish {race.firsts} {race.firsts === 1 ? 'time' : 'times'}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Numbers */}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.label} className="card p-4">
            <p className="font-serif text-3xl font-semibold text-ink tabular-nums">
              <CountUp value={tile.value} decimals={tile.decimals} />
            </p>
            <p className="mt-0.5 text-sm text-stone-500">{tile.label}</p>
          </li>
        ))}
      </ul>

      {/* Right now */}
      {current && (
        <Link
          href="/"
          className="card flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5"
        >
          <BookCover
            coverUrl={current.cover_url}
            title={current.title}
            author={current.author}
            className="aspect-[2/3] w-12 shrink-0"
          />
          <div className="min-w-0">
            <p className="eyebrow text-accent">Right now</p>
            <p className="font-serif text-lg leading-snug font-semibold text-ink">
              {currentFinish
                ? `Finished ${current.title} on ${formatDate(todayStr(new Date(currentFinish.finished_at)), {
                    withYear: false,
                  })}`
                : `Still reading ${current.title}`}
            </p>
          </div>
        </Link>
      )}

      {/* Fun facts about how they read */}
      {(critic || twin || hasHotTake || race) && (
        <section>
          <h2 className="section-title mb-3">Reader report</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {critic && (
              <li className="rounded-2xl border-2 border-ink bg-amber-100 p-4">
                <p className="eyebrow">How they score</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">{critic.title}</p>
                <p className="text-sm text-stone-700">{critic.detail}.</p>
              </li>
            )}
            {twin && (
              <li className="rounded-2xl border-2 border-ink bg-emerald-100 p-4">
                <p className="eyebrow">Taste twin</p>
                <div className="mt-1.5 flex items-center gap-3">
                  <Avatar
                    name={twin.other.display_name}
                    url={twin.other.avatar_url}
                    size={10}
                    showTooltip={false}
                    profileId={twin.other.id}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-xl font-semibold text-ink">
                      {twin.other.display_name}
                    </p>
                    <p className="text-sm text-stone-700">
                      {twin.gap < 0.05 ? 'Identical scores' : `${twin.gap.toFixed(1)} points apart`} across{' '}
                      {twin.shared} books
                    </p>
                  </div>
                </div>
              </li>
            )}
            {opposite && opposite.gap > (twin?.gap ?? 0) && (
              <li className="rounded-2xl border-2 border-ink bg-rose-100 p-4">
                <p className="eyebrow">Agrees least with</p>
                <div className="mt-1.5 flex items-center gap-3">
                  <Avatar
                    name={opposite.other.display_name}
                    url={opposite.other.avatar_url}
                    size={10}
                    showTooltip={false}
                    profileId={opposite.other.id}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-xl font-semibold text-ink">
                      {opposite.other.display_name}
                    </p>
                    <p className="text-sm text-stone-700">
                      {opposite.gap.toFixed(1)} points apart across {opposite.shared} books
                    </p>
                  </div>
                </div>
              </li>
            )}
            {hasHotTake && (
              <li className="rounded-2xl border-2 border-ink bg-violet-100 p-4">
                <p className="eyebrow">Hottest take</p>
                <Link href={`/books/${hotTake.book.id}`} className="group mt-1.5 flex items-center gap-3">
                  <BookCover
                    coverUrl={hotTake.book.cover_url}
                    title={hotTake.book.title}
                    author={hotTake.book.author}
                    className="aspect-[2/3] w-11 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink group-hover:underline">
                      {hotTake.book.title}
                    </p>
                    <p className="text-sm text-stone-700">
                      Gave it {Number.isInteger(hotTake.rating) ? hotTake.rating : hotTake.rating.toFixed(1)}; everyone
                      else averaged {hotTake.others!.toFixed(1)}
                    </p>
                  </div>
                </Link>
              </li>
            )}
            {race && (
              <li className="rounded-2xl border-2 border-ink bg-sky-100 p-4">
                <p className="eyebrow">At the finish line</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  {race.firsts > 0
                    ? `First across ${race.firsts} ${race.firsts === 1 ? 'time' : 'times'}`
                    : race.lasts > 0
                      ? `Last in ${race.lasts} ${race.lasts === 1 ? 'time' : 'times'}`
                      : `${race.finishCount} ${race.finishCount === 1 ? 'finish' : 'finishes'} logged`}
                </p>
                <p className="text-sm text-stone-700">
                  {race.averageDays !== null
                    ? `Takes ${race.averageDays.toFixed(0)} days on average`
                    : 'No timed finishes yet'}
                  {race.firsts > 0 && race.lasts > 0 ? `, and last in ${race.lasts}` : ''}
                  {race.fastest ? `. Quickest: ${race.fastest.book.title} in ${race.fastest.days}` : ''}.
                </p>
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Picks */}
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="section-title">{isMe ? 'Your picks' : `${firstName}’s picks`}</h2>
          {averagePick !== null && (
            <p className="text-sm text-stone-500">The club scored them {averagePick.toFixed(1)} on average</p>
          )}
        </div>
        {picks.length === 0 ? (
          <p className="empty-state">No picks yet.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-x-3 gap-y-7 sm:grid-cols-5 sm:gap-x-5">
            {picks.map(({ book, average: score }) => (
              <li key={book.id}>
                <Link
                  href={`/books/${book.id}`}
                  title={book.title}
                  className="relative block transition-transform hover:-translate-y-1"
                >
                  <BookCover
                    coverUrl={book.cover_url}
                    title={book.title}
                    author={book.author}
                    className="aspect-[2/3] w-full"
                  />
                  {score !== null ? (
                    <span className="absolute -top-2.5 -right-2">
                      <ScoreBadge rating={score} size="sm" />
                    </span>
                  ) : (
                    book.status === 'reading' && (
                      <span className="chip absolute -top-2.5 -right-2 bg-amber-200 px-2 text-[10px]">
                        Reading
                      </span>
                    )
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {suggestions.length > 0 && (
          <p className="mt-4 text-sm text-stone-500">
            Also has {suggestions.length} {suggestions.length === 1 ? 'book' : 'books'} waiting on the{' '}
            <Link href="/want-to-read" className="font-bold text-accent hover:underline">
              Want to Read list
            </Link>
            : {suggestions.slice(0, 4).map((b) => b.title).join(', ')}
            {suggestions.length > 4 ? '…' : ''}.
          </p>
        )}
      </section>

      {/* Ratings, best to worst */}
      <section className="card p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="section-title">{isMe ? 'Your ratings' : `${firstName}’s ratings`}</h2>
          {averageGiven !== null && (
            <p className="text-sm text-stone-500">
              {ranked.length} rated · average {averageGiven.toFixed(1)}
            </p>
          )}
        </div>
        {ranked.length === 0 && unfinished.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">Nothing rated yet.</p>
        ) : (
          <ol className="mt-4 space-y-2">
            {ranked.map((r, i) => (
              <li key={r.book.id}>
                <Link
                  href={`/books/${r.book.id}`}
                  className="group flex items-center gap-3 rounded-2xl border-2 border-ink bg-white px-3 py-2 shadow-[0_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
                >
                  <span className="w-6 shrink-0 text-center font-serif text-lg font-semibold text-stone-400 tabular-nums">
                    {i + 1}
                  </span>
                  <BookCover
                    coverUrl={r.book.cover_url}
                    title={r.book.title}
                    author={r.book.author}
                    className="aspect-[2/3] w-8 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-serif font-semibold text-ink group-hover:underline">
                      {r.book.title}
                    </span>
                    <span className="block truncate text-xs text-stone-500">
                      {r.book.author}
                      {r.others !== null && (
                        <>
                          {r.book.author ? ' · ' : ''}everyone else: {r.others.toFixed(1)}
                        </>
                      )}
                    </span>
                  </span>
                  <ScoreBadge rating={r.rating} size="sm" decimals={Number.isInteger(r.rating) ? 0 : 1} />
                </Link>
              </li>
            ))}
            {unfinished.map((book) => (
              <li key={book.id}>
                <Link
                  href={`/books/${book.id}`}
                  className="group flex items-center gap-3 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-3 py-2"
                >
                  <span className="w-6 shrink-0 text-center text-stone-300">–</span>
                  <span className="min-w-0 flex-1 truncate font-serif font-semibold text-stone-600 group-hover:underline">
                    {book.title}
                  </span>
                  <span className="chip bg-stone-200">Did not finish</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Quotes they saved */}
      {memberQuotes.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Lines {isMe ? 'you' : firstName} saved</h2>
          <ul className="gap-4 sm:columns-2">
            {memberQuotes.slice(0, 6).map((quote) => (
              <li key={quote.id} className="card mb-5 break-inside-avoid bg-amber-50 p-4">
                <blockquote className="font-serif leading-relaxed text-stone-800 italic">
                  “{quote.quote_text}”
                </blockquote>
                <p className="mt-2 text-xs text-stone-500">
                  <Link href={`/books/${quote.book_id}`} className="font-medium hover:underline">
                    {bookById.get(quote.book_id)!.title}
                  </Link>
                  {quote.page_number ? `, p. ${quote.page_number}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Everyone else */}
      <section>
        <h2 className="section-title mb-3">The rest of the club</h2>
        <ul className="flex flex-wrap gap-3">
          {members
            .filter((p) => p.id !== member.id)
            .sort((a, b) => a.display_name.localeCompare(b.display_name))
            .map((p) => (
              <li key={p.id}>
                <Link
                  href={`/members/${p.id}`}
                  className="flex items-center gap-2 rounded-full border-2 border-ink bg-white py-1 pr-3.5 pl-1 text-sm font-bold text-ink shadow-[0_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
                >
                  <Avatar name={p.display_name} url={p.avatar_url} size={8} showTooltip={false} />
                  {p.display_name}
                </Link>
              </li>
            ))}
        </ul>
      </section>
    </div>
  )
}
