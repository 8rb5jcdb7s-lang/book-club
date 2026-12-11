import { resolveFavorites, type Favorite } from '@/lib/favorites'
import type { Metadata } from 'next'
import Link from 'next/link'
import Avatar from '@/components/Avatar'
import BadgeToken from '@/components/BadgeToken'
import BookCover from '@/components/BookCover'
import { formatDate } from '@/lib/dates'
import { memberBadges, type Vote } from '@/lib/funStats'
import { personalStats, withoutClubReads, type PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import type { Book, BookFinish, Profile, Quote, RatingNote } from '@/lib/types'

export const metadata: Metadata = { title: 'Club' }

function Stars({ value }: { value: number }) {
  return (
    <span className="tracking-tight text-amber-500" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(Math.round(value))}
      <span className="text-stone-300">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  )
}

/** Something a member did lately, for the feed. */
type Happening = {
  key: string
  when: string
  member: Profile
  verb: string
  title: string
  author: string | null
  coverUrl: string | null
  href: string
  stars: number | null
  note: string | null
}

export default async function ClubPage() {
  const supabase = await createClient()
  const [
    { data: profiles },
    { data: books },
    { data: ratingsNotes },
    { data: quotes },
    { data: finishes },
    { data: votes },
    { data: personals },
    { data: favoriteRows },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase.from('profiles').select('*').order('display_name'),
    supabase.from('books').select('*'),
    supabase.from('ratings_notes').select('*'),
    supabase.from('quotes').select('*'),
    supabase.from('book_finishes').select('*'),
    supabase.from('book_votes').select('book_id, user_id'),
    // Missing until the Personals table exists; the page copes without it.
    supabase
      .from('personal_books')
      .select(
        'id, user_id, title, author, cover_url, page_count, publish_year, status, rating, date_started, date_finished, note, source, created_at'
      )
      .limit(5000),
    // Missing until the favorites migration has been run.
    supabase.from('favorites').select('*'),
    getSessionUser(supabase),
  ])

  const members = (profiles as Profile[] | null) ?? []
  const allBooks = (books as Book[] | null) ?? []
  const bookById = new Map(allBooks.map((b) => [b.id, b]))
  const finishedIds = new Set(allBooks.filter((b) => b.status === 'finished').map((b) => b.id))
  const allRatings = ((ratingsNotes as RatingNote[] | null) ?? []).filter((r) =>
    finishedIds.has(r.book_id)
  )
  const allFinishes = (finishes as BookFinish[] | null) ?? []
  const allPersonals = withoutClubReads((personals as PersonalBook[] | null) ?? [], allBooks)

  const allFavorites = (favoriteRows as Favorite[] | null) ?? []

  const everyone = members.map((member) => {
    const mine = allPersonals.filter((p) => p.user_id === member.id)
    const read = mine
      .filter((p) => p.status === 'read')
      .sort((a, b) => (b.date_finished ?? '').localeCompare(a.date_finished ?? ''))
    const stats = personalStats(mine)
    const rated = allRatings.filter((r) => r.user_id === member.id && r.rating !== null)
    const top = [...rated].sort((a, b) => (b.rating as number) - (a.rating as number))[0]
    const scores = allRatings
      .filter((r) => r.user_id === member.id && r.rating !== null)
      .map((r) => r.rating as number)
    return {
      member,
      reading: mine.filter((p) => p.status === 'reading'),
      lastRead: read.find((p) => p.date_finished) ?? null,
      // The last one is already shown large; these are the ones before it.
      recent: read.filter((p) => p.cover_url).slice(1, 8),
      stats,
      loved: resolveFavorites(
        allFavorites.filter((f) => f.user_id === member.id),
        allBooks,
        (personals as PersonalBook[] | null) ?? []
      ),
      favourite: top ? { book: bookById.get(top.book_id), score: top.rating as number } : null,
      personalCount: read.length,
      clubCount: scores.length,
      clubAverage: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
      badges: memberBadges({
        userId: member.id,
        books: allBooks,
        ratingsNotes: allRatings,
        finishes: allFinishes,
        quotes: (quotes as Quote[] | null) ?? [],
        votes: (votes as Vote[] | null) ?? [],
        profiles: members,
      }).filter((badge) => badge.earned),
    }
  })

  // Your own profile leads, then whoever has the most to look at.
  const fullness = (card: (typeof everyone)[number]) =>
    card.clubCount * 2 +
    card.personalCount +
    card.reading.length +
    card.badges.length * 2 +
    card.loved.length * 2 +
    (card.member.avatar_url ? 5 : 0) +
    (card.member.bio ? 5 : 0)
  const cards = [...everyone].sort(
    (a, b) =>
      Number(b.member.id === user?.id) - Number(a.member.id === user?.id) ||
      fullness(b) - fullness(a) ||
      a.member.display_name.localeCompare(b.member.display_name)
  )

  // The feed: personal books finished or started, and club books finished.
  const memberById = new Map(members.map((m) => [m.id, m]))
  const happenings: Happening[] = []
  for (const p of allPersonals) {
    const member = memberById.get(p.user_id)
    if (!member) continue
    // Books with no finish date (old Goodreads history) have no place on a timeline.
    const when = p.status === 'read' ? p.date_finished : p.created_at.slice(0, 10)
    if (!when) continue
    happenings.push({
      key: `p-${p.id}`,
      when,
      member,
      verb: p.status === 'read' ? 'finished' : 'is reading',
      title: p.title,
      author: p.author,
      coverUrl: p.cover_url,
      href: `/members/${member.id}#personals`,
      stars: p.rating,
      note: p.note,
    })
  }
  for (const f of allFinishes) {
    const member = memberById.get(f.user_id)
    const book = bookById.get(f.book_id)
    if (!member || !book) continue
    happenings.push({
      key: `c-${f.book_id}-${f.user_id}`,
      when: f.finished_at.slice(0, 10),
      member,
      verb: 'finished the club book',
      title: book.title,
      author: book.author,
      coverUrl: book.cover_url,
      href: `/books/${book.id}`,
      stars: null,
      note: null,
    })
  }
  happenings.sort((a, b) => b.when.localeCompare(a.when))
  const feed = happenings.slice(0, 20)

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="page-title">
          The club
          <span className="title-count" aria-label={`${members.length} readers`}>
            {members.length}
          </span>
        </h1>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2">
        {cards.map(
          ({
            member,
            reading,
            lastRead,
            recent,
            stats,
            loved,
            favourite,
            personalCount,
            clubCount,
            clubAverage,
            badges,
          }) => (
            <li key={member.id}>
              <Link
                href={`/members/${member.id}`}
                className="card flex h-full flex-col gap-3 p-4 transition-transform hover:-translate-y-0.5 sm:p-5"
              >
                <div className="flex items-center gap-3">
                  <Avatar
                    name={member.display_name}
                    url={member.avatar_url}
                    size={14}
                    showTooltip={false}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-serif text-xl font-semibold text-ink">
                      {member.display_name}
                      {member.id === user?.id && (
                        <span className="ml-2 align-middle font-sans text-xs font-extrabold text-stone-400">
                          you
                        </span>
                      )}
                    </p>
                    <p className="text-xs font-bold text-stone-500">
                      {[
                        `${clubCount} club ${clubCount === 1 ? 'book' : 'books'} rated`,
                        clubAverage !== null ? `avg ${clubAverage.toFixed(1)}` : '',
                        personalCount > 0 ? `${personalCount} personals` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                {member.bio && <p className="line-clamp-2 text-sm text-stone-700">{member.bio}</p>}

                {loved.length > 0 && (
                  <div>
                    <p className="eyebrow mb-1.5">
                      <span aria-hidden="true" className="text-rose-500">
                        ♥
                      </span>{' '}
                      Favorites
                    </p>
                    <div className="flex gap-2">
                      {loved.map((book) => (
                        <span key={book.favoriteId} title={book.title} className="shrink-0">
                          <BookCover
                            coverUrl={book.cover_url}
                            title={book.title}
                            author={book.author}
                            className="h-[5.25rem] w-14"
                            size="sm"
                            whole
                          />
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(reading.length > 0 || lastRead) && (
                  <div className="panel flex items-center gap-3 p-3">
                    <BookCover
                      coverUrl={(reading[0] ?? lastRead)!.cover_url}
                      title={(reading[0] ?? lastRead)!.title}
                      author={(reading[0] ?? lastRead)!.author}
                      className="h-[4.5rem] w-12 shrink-0"
                      size="sm"
                      whole
                    />
                    <div className="min-w-0 text-sm">
                      <p className="eyebrow">
                        {reading.length > 0 ? 'Reading on the side' : 'Last personal read'}
                      </p>
                      <p className="line-clamp-1 font-serif font-semibold text-ink">
                        {(reading[0] ?? lastRead)!.title}
                      </p>
                      <p className="line-clamp-1 text-xs text-stone-500">
                        {reading.length > 1
                          ? `and ${reading.length - 1} more on the go`
                          : (reading[0] ?? lastRead)!.author}
                      </p>
                      {reading.length === 0 && lastRead?.rating != null && (
                        <Stars value={lastRead.rating} />
                      )}
                    </div>
                  </div>
                )}

                {personalCount >= 5 && (
                  <div className="space-y-2">
                    {stats.traits.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5">
                        {stats.traits.slice(0, 3).map((trait) => (
                          <li
                            key={trait.name}
                            className="chip px-2 py-0.5 text-xs"
                            title={trait.why}
                          >
                            <span aria-hidden>{trait.emoji}</span> {trait.name}
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="text-xs font-bold text-stone-500">
                      {[
                        stats.averageRating !== null
                          ? `${stats.averageRating.toFixed(1)}★ personal average`
                          : '',
                        stats.pages > 0 ? `${stats.pages.toLocaleString('en-US')} pages` : '',
                        stats.authors[0] && stats.authors[0].count > 1
                          ? `most read: ${stats.authors[0].name}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {recent.length > 0 && (
                      <div className="flex gap-1.5">
                        {recent.map((p) => (
                          <BookCover
                            key={p.id}
                            coverUrl={p.cover_url}
                            title={p.title}
                            author={p.author}
                            className="h-[3.75rem] w-10 shrink-0"
                            size="sm"
                            whole
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {favourite?.book && (
                  <p className="text-sm text-stone-700">
                    <span className="eyebrow mr-1.5">Club favourite</span>
                    <span className="font-serif font-semibold text-ink">
                      {favourite.book.title}
                    </span>
                    <span className="text-stone-500"> · {favourite.score}/10</span>
                  </p>
                )}

                {badges.length > 0 && (
                  <div className="mt-auto flex flex-wrap items-center gap-1.5">
                    {badges.slice(0, 7).map((badge) => (
                      <BadgeToken key={badge.key} badge={badge} small />
                    ))}
                    {badges.length > 7 && (
                      <span className="text-xs font-extrabold text-stone-500">
                        +{badges.length - 7}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            </li>
          )
        )}
      </ul>

      <section>
        <h2 className="section-title mb-3">Lately</h2>
        {feed.length === 0 ? (
          <p className="empty-state">Nothing yet. Finish a book and it shows up here.</p>
        ) : (
          <ol className="card divide-y-2 divide-stone-100">
            {feed.map((h) => (
              <li key={h.key}>
                <Link
                  href={h.href}
                  className="flex items-start gap-3 p-3 hover:bg-amber-50/60 sm:p-4"
                >
                  <Avatar
                    name={h.member.display_name}
                    url={h.member.avatar_url}
                    size={9}
                    showTooltip={false}
                  />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="text-stone-700">
                      <span className="font-extrabold text-ink">{h.member.display_name}</span>{' '}
                      {h.verb} <span className="font-serif font-semibold text-ink">{h.title}</span>
                      {h.author && <span className="text-stone-500"> by {h.author}</span>}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
                      {h.stars !== null && <Stars value={h.stars} />}
                      <span>{formatDate(h.when)}</span>
                    </p>
                    {h.note && (
                      <p className="mt-1 line-clamp-2 text-xs leading-snug text-stone-600 italic">
                        “{h.note}”
                      </p>
                    )}
                  </div>
                  <BookCover
                    coverUrl={h.coverUrl}
                    title={h.title}
                    author={h.author}
                    className="h-[3.75rem] w-10 shrink-0"
                    size="sm"
                    whole
                  />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
