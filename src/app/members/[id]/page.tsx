import BackLink from '@/components/BackLink'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import Avatar from '@/components/Avatar'
import BadgeToken from '@/components/BadgeToken'
import BookCover from '@/components/BookCover'
import CountUp from '@/components/CountUp'
import FavoritesShelf from '@/components/FavoritesShelf'
import Fold from '@/components/Fold'
import Personals from '@/components/Personals'
import ScoreBadge from '@/components/ScoreBadge'
import { formatDate, todayStr } from '@/lib/dates'
import { finishSummaries, ratingDistribution } from '@/lib/stats'
import { resolveFavorites, type Favorite } from '@/lib/favorites'
import {
  deadlineRecords,
  memberBadges,
  mobyDicks,
  pagesByMember,
  pickKarma,
  ratingDrift,
  selfLove,
  type Vote,
} from '@/lib/funStats'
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
    { data: votes },
    { data: favoriteRows },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase.from('profiles').select('*'),
    supabase.from('books').select('*'),
    supabase.from('ratings_notes').select('*'),
    supabase.from('quotes').select('*'),
    supabase.from('book_finishes').select('*'),
    // Missing until the votes migration has been run; the page copes without it.
    supabase.from('book_votes').select('book_id, user_id'),
    // Missing until the favorites migration has been run.
    supabase.from('favorites').select('*').eq('user_id', id),
    getSessionUser(supabase),
  ])

  const members = (profiles as Profile[] | null) ?? []
  const member = members.find((p) => p.id === id)
  if (!member) notFound()

  const allBooks = (books as Book[] | null) ?? []
  const bookById = new Map(allBooks.map((b) => [b.id, b]))
  const read = allBooks.filter((b) => b.status === 'finished')
  const current = allBooks.find((b) => b.status === 'reading') ?? null
  // Scores for the book still being read stay off the page until it's wrapped up.
  const allRatings = ((ratingsNotes as RatingNote[] | null) ?? []).filter(
    (r) => bookById.get(r.book_id)?.status === 'finished'
  )
  const allFinishes = (finishes as BookFinish[] | null) ?? []
  const isMe = user?.id === member.id

  // --- Their five favourites ---------------------------------------------------
  const favoriteList = (favoriteRows as Favorite[] | null) ?? []
  const lovedPersonalIds = favoriteList.flatMap((f) =>
    f.personal_book_id ? [f.personal_book_id] : []
  )
  const { data: lovedPersonals } = lovedPersonalIds.length
    ? await supabase
        .from('personal_books')
        .select('id, title, author, cover_url')
        .in('id', lovedPersonalIds)
    : { data: [] }
  const favorites = resolveFavorites(favoriteList, allBooks, lovedPersonals ?? [])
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
    .map((r) => ({
      rating: r.rating,
      book: bookById.get(r.book_id)!,
      others: average(othersOn(r.book_id)),
    }))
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
  const byLead = [...compared].sort((a, b) => b.rating - b.others! - (a.rating - a.others!))
  const lovedMore = byLead[0] && byLead[0].rating - byLead[0].others! >= 1 ? byLead[0] : null
  const lovedLess =
    byLead.length > 1 && byLead[byLead.length - 1].rating - byLead[byLead.length - 1].others! <= -1
      ? byLead[byLead.length - 1]
      : null
  const outliers = [
    ...(lovedMore
      ? [{ label: 'Loved it more than anyone', take: lovedMore, tone: 'bg-violet-100' }]
      : []),
    ...(lovedLess ? [{ label: 'Wasn’t having it', take: lovedLess, tone: 'bg-orange-100' }] : []),
  ]

  // --- Extra stats -------------------------------------------------------------
  const allQuotes = (quotes as Quote[] | null) ?? []
  const fingerprint = ratingDistribution(scored)
  const maxFingerprint = Math.max(1, ...fingerprint)
  const scoresUsed = fingerprint.filter((n) => n > 0).length
  const usualScore = fingerprint.indexOf(maxFingerprint) + 1
  const drift = ratingDrift(allRatings, read, member.id)
  const pagesRead = pagesByMember(read, allRatings, allFinishes, [member])[0] ?? null
  const deadlines = deadlineRecords(read, allFinishes, [member])[0] ?? null
  const karma = pickKarma(read, allRatings, members).find((k) => k.profile.id === member.id) ?? null
  const ownPicks = selfLove(read, allRatings, [member])[0] ?? null
  const badges = memberBadges({
    userId: member.id,
    books: allBooks,
    ratingsNotes: allRatings,
    finishes: allFinishes,
    quotes: allQuotes,
    votes: (votes as Vote[] | null) ?? [],
    profiles: members,
  })
  const earnedCount = badges.filter((badge) => badge.earned).length

  // --- Their picks -----------------------------------------------------------
  const picks = allBooks
    .filter((b) => b.picked_by === member.id && b.status !== 'queued')
    .sort((a, b) => (b.date_started ?? b.created_at).localeCompare(a.date_started ?? a.created_at))
    .map((book) => ({
      book,
      average: average(
        allRatings
          .filter((r) => r.book_id === book.id && r.rating !== null)
          .map((r) => r.rating as number)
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
    .filter(
      (t): t is { other: Profile; shared: number; gap: number } => t.gap !== null && t.shared >= 2
    )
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

  const memberQuotes = allQuotes
    .filter((q) => q.user_id === member.id && bookById.has(q.book_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const critic = criticGap !== null ? criticLabel(criticGap) : null
  const tiles: { label: string; value: number; decimals: number }[] = [
    {
      label: ranked.length === 1 ? 'book rated' : 'books rated',
      value: ranked.length,
      decimals: 0,
    },
    ...(averageGiven !== null
      ? [{ label: 'average score given', value: averageGiven, decimals: 1 }]
      : []),
    { label: picks.length === 1 ? 'pick' : 'picks', value: picks.length, decimals: 0 },
    ...(averagePick !== null
      ? [{ label: 'club average for their picks', value: averagePick, decimals: 1 }]
      : []),
  ]

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <BackLink href="/club">The club</BackLink>
      {/* Who they are */}
      <section className="card overflow-hidden">
        <div className="h-20 border-b-2 border-ink bg-sun sm:h-24" />
        <div className="px-5 pb-5 sm:px-7 sm:pb-6">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-3 sm:-mt-14">
            <Avatar
              name={member.display_name}
              url={member.avatar_url}
              size={28}
              showTooltip={false}
              sticker
            />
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
            <span className="chip bg-white">
              In the club since {formatDate(member.created_at.slice(0, 10))}
            </span>
            {critic && <span className="chip bg-amber-100">{critic.title}</span>}
            {favoriteGenre && <span className="chip bg-sky-100">Loves {favoriteGenre.genre}</span>}
            {race && race.firsts > 0 && (
              <span className="chip bg-emerald-100">
                First to finish {race.firsts} {race.firsts === 1 ? 'time' : 'times'}
              </span>
            )}
          </div>
          {/* Badges: the earned ones as little tokens, the full set in a drop-down */}
          <details className="group/badges mt-4">
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 [&::-webkit-details-marker]:hidden">
              {badges
                .filter((badge) => badge.earned)
                .map((badge) => (
                  <BadgeToken key={badge.key} badge={badge} />
                ))}
              <span className="ml-1 inline-flex items-center gap-1 rounded-full border-2 border-stone-300 px-2.5 py-1 text-xs font-extrabold text-stone-600 group-open/badges:border-ink group-open/badges:text-ink">
                {earnedCount} of {badges.length} badges
                <svg
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  className="size-3 transition-transform group-open/badges:rotate-180"
                >
                  <path
                    d="m5 7.500 5 5 5-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.400"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </summary>
            <div className="pt-4">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[...badges.filter((x) => x.earned), ...badges.filter((x) => !x.earned)].map(
                  (badge, i) => (
                    <li
                      key={badge.key}
                      title={badge.how}
                      className={`flex flex-col items-center rounded-2xl border-2 px-2 py-3 text-center ${
                        badge.earned
                          ? 'rise-in border-ink bg-white shadow-[0_3px_0_0_var(--color-ink)]'
                          : 'border-dashed border-stone-300'
                      }`}
                      style={badge.earned ? { animationDelay: `${i * 60}ms` } : undefined}
                    >
                      <span
                        aria-hidden
                        className={`flex size-12 items-center justify-center rounded-full border-2 text-2xl ${
                          badge.earned
                            ? 'border-ink bg-sun'
                            : 'border-stone-300 bg-stone-100 opacity-50 grayscale'
                        }`}
                      >
                        {badge.emoji}
                      </span>
                      <p
                        className={`mt-2 text-sm font-extrabold ${badge.earned ? 'text-ink' : 'text-stone-400'}`}
                      >
                        {badge.name}
                      </p>
                      <p
                        className={`mt-0.5 line-clamp-2 text-xs ${badge.earned ? 'text-stone-600' : 'text-stone-400'}`}
                      >
                        {badge.earned ? (badge.detail ?? badge.how) : badge.how}
                      </p>
                    </li>
                  )
                )}
              </ul>
            </div>
          </details>
        </div>
      </section>

      {favoriteRows && <FavoritesShelf favorites={favorites} isMe={isMe} />}

      {/* The main event: what they read outside the club */}
      <Personals memberId={member.id} firstName={firstName} isMe={isMe} />

      {/* Everything from the books read together, tucked into drop-downs */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 pt-2">
        <h2 className="section-title">In the club</h2>
        <Link href="/club" className="text-sm font-bold text-accent hover:underline">
          Everyone in the club →
        </Link>
      </div>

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
            size="sm"
          />
          <div className="min-w-0">
            <p className="eyebrow text-accent">Right now</p>
            <p className="font-serif text-lg leading-snug font-semibold text-ink">
              {currentFinish
                ? `Finished ${current.title} on ${formatDate(
                    todayStr(new Date(currentFinish.finished_at)),
                    {
                      withYear: false,
                    }
                  )}`
                : `Still reading ${current.title}`}
            </p>
          </div>
        </Link>
      )}

      {(critic || twin || outliers.length > 0 || race || scored.length > 0) && (
        <Fold title="Reader report" hint={critic?.title ?? null}>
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
                      {twin.gap < 0.05 ? 'Identical scores' : `${twin.gap.toFixed(1)} points apart`}{' '}
                      across {twin.shared} books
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
            {outliers.map(({ label, take, tone }) => (
              <li key={label} className={`rounded-2xl border-2 border-ink p-4 ${tone}`}>
                <p className="eyebrow">{label}</p>
                <Link
                  href={`/books/${take.book.id}`}
                  className="group mt-1.5 flex items-center gap-3"
                >
                  <BookCover
                    coverUrl={take.book.cover_url}
                    title={take.book.title}
                    author={take.book.author}
                    className="aspect-[2/3] w-11 shrink-0"
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-serif text-lg leading-snug font-semibold text-ink group-hover:underline">
                      {take.book.title}
                    </p>
                    <p className="text-sm text-stone-700">
                      Gave it {Number.isInteger(take.rating) ? take.rating : take.rating.toFixed(1)}
                      ; everyone else averaged {take.others!.toFixed(1)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
            {scored.length > 0 && (
              <li className="rounded-2xl border-2 border-ink bg-white p-4">
                <p className="eyebrow">Score fingerprint</p>
                <ol className="mt-2 grid h-16 grid-cols-10 items-end gap-1" aria-hidden>
                  {fingerprint.map((n, i) => (
                    <li key={i} className="flex h-full flex-col justify-end">
                      <span
                        className={`grow-y block rounded-t-md ${n > 0 ? 'border-2 border-b-0 border-ink' : ''}`}
                        style={{
                          height: n > 0 ? `${Math.max(12, (n / maxFingerprint) * 100)}%` : '3px',
                          backgroundColor:
                            n > 0 ? `hsl(${(i / 9) * 120}, 75%, 72%)` : 'var(--color-stone-200)',
                          animationDelay: `${i * 40}ms`,
                        }}
                      />
                      <span className="mt-1 text-center text-[10px] font-semibold text-stone-500">
                        {i + 1}
                      </span>
                    </li>
                  ))}
                </ol>
                <p className="mt-1.5 text-sm text-stone-700">
                  Uses {scoresUsed} of the 10 scores; most often gives a {usualScore}.
                </p>
              </li>
            )}
            {drift && (
              <li className="rounded-2xl border-2 border-ink bg-lime-100 p-4">
                <p className="eyebrow">Over time</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  {drift.delta <= -0.4
                    ? 'Getting harsher'
                    : drift.delta >= 0.4
                      ? 'Getting softer'
                      : 'Steady as ever'}
                </p>
                <p className="text-sm text-stone-700">
                  Averaged {drift.early.toFixed(1)} on their earlier books and{' '}
                  {drift.late.toFixed(1)} on the recent ones.
                </p>
              </li>
            )}
            {pagesRead && (
              <li className="rounded-2xl border-2 border-ink bg-violet-100 p-4">
                <p className="eyebrow">Pages turned</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  {pagesRead.pages.toLocaleString()} pages
                </p>
                <p className="text-sm text-stone-700">
                  Across {pagesRead.books.length} {pagesRead.books.length === 1 ? 'book' : 'books'}.
                  That’s {mobyDicks(pagesRead.pages)}.
                </p>
              </li>
            )}
            {deadlines && (
              <li className="rounded-2xl border-2 border-ink bg-rose-100 p-4">
                <p className="eyebrow">Deadlines</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  On time {deadlines.onTime} of {deadlines.total}
                </p>
                <p className="text-sm text-stone-700">
                  {deadlines.bestStreak > 1
                    ? `Best run: ${deadlines.bestStreak} in a row.`
                    : deadlines.onTime === 0
                      ? 'Fashionably late, every time.'
                      : 'No streak yet.'}
                </p>
              </li>
            )}
            {karma && (
              <li className="rounded-2xl border-2 border-ink bg-emerald-100 p-4">
                <p className="eyebrow">Pick karma</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  {karma.delta >= 0.3
                    ? 'Gets more than they give'
                    : karma.delta <= -0.3
                      ? 'Gives more than they get'
                      : 'All square'}
                </p>
                <p className="text-sm text-stone-700">
                  The club gives their picks {karma.received.toFixed(1)}; they give everyone else’s{' '}
                  {karma.given.toFixed(1)}.
                </p>
              </li>
            )}
            {ownPicks && (
              <li className="rounded-2xl border-2 border-ink bg-amber-100 p-4">
                <p className="eyebrow">Self-love score</p>
                <p className="mt-1 font-serif text-xl font-semibold text-ink">
                  {ownPicks.delta >= 0.3
                    ? 'Backs their own picks'
                    : ownPicks.delta <= -0.3
                      ? 'Their own harshest critic'
                      : 'Fair to their own picks'}
                </p>
                <p className="text-sm text-stone-700">
                  Scores their own picks {ownPicks.own.toFixed(1)}; everyone else gives them{' '}
                  {ownPicks.others.toFixed(1)}.
                </p>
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
                  {race.fastest
                    ? `. Quickest: ${race.fastest.book.title} in ${race.fastest.days}`
                    : ''}
                  .
                </p>
              </li>
            )}
          </ul>
        </Fold>
      )}

      {/* Picks */}
      <Fold
        title={isMe ? 'Your picks' : `${firstName}’s picks`}
        hint={`${picks.length} ${picks.length === 1 ? 'pick' : 'picks'}${
          averagePick !== null ? ` · club scored them ${averagePick.toFixed(1)}` : ''
        }`}
      >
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
            Also has {suggestions.length} {suggestions.length === 1 ? 'book' : 'books'} waiting on
            the{' '}
            <Link href="/want-to-read" className="font-bold text-accent hover:underline">
              Want to Read list
            </Link>
            :{' '}
            {suggestions
              .slice(0, 4)
              .map((b) => b.title)
              .join(', ')}
            {suggestions.length > 4 ? '…' : ''}.
          </p>
        )}
      </Fold>

      {/* Ratings, best to worst */}
      <Fold
        title={isMe ? 'Your club ratings' : `${firstName}’s club ratings`}
        hint={
          averageGiven !== null
            ? `${ranked.length} rated · average ${averageGiven.toFixed(1)}`
            : null
        }
      >
        <div className="card p-5 sm:p-6">
          {ranked.length === 0 && unfinished.length === 0 ? (
            <p className="text-sm text-stone-500">Nothing rated yet.</p>
          ) : (
            <ol className="space-y-2">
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
                      size="sm"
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
                    <ScoreBadge
                      rating={r.rating}
                      size="sm"
                      decimals={Number.isInteger(r.rating) ? 0 : 1}
                    />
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
        </div>
      </Fold>

      {/* Quotes they saved */}
      {memberQuotes.length > 0 && (
        <Fold
          title={`Lines ${isMe ? 'you' : firstName} saved`}
          hint={`${memberQuotes.length} ${memberQuotes.length === 1 ? 'line' : 'lines'}`}
        >
          <ul className="gap-4 sm:columns-2">
            {memberQuotes.slice(0, 6).map((quote) => (
              // Padding, not margin, so a card's shadow never spills into the next column.
              <li key={quote.id} className="break-inside-avoid pb-5">
                <div className="card bg-amber-50 p-4">
                  <blockquote className="font-serif leading-relaxed text-stone-800 italic">
                    “{quote.quote_text}”
                  </blockquote>
                  <p className="mt-2 text-xs text-stone-500">
                    <Link href={`/books/${quote.book_id}`} className="font-medium hover:underline">
                      {bookById.get(quote.book_id)!.title}
                    </Link>
                    {quote.page_number ? `, p. ${quote.page_number}` : ''}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </div>
  )
}
