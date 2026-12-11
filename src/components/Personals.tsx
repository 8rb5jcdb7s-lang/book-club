import PersonalShelf from '@/components/PersonalShelf'
import PersonalStats from '@/components/PersonalStats'
import type { sharedShelf } from '@/lib/personalInsights'
import { todayStr } from '@/lib/dates'
import { withoutClubReads, type ClubRead, type PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'

type OtherBook = Parameters<typeof sharedShelf>[1][number]

/**
 * The Personals section of a member's page: what they read outside the club.
 * Nothing here feeds the club's history, stats or picks. Leaves itself out
 * until the personal_books table exists, and for other members' empty lists.
 */
export default async function Personals({
  memberId,
  firstName,
  isMe,
}: {
  memberId: string
  firstName: string
  isMe: boolean
}) {
  const supabase = await createClient()
  const columns =
    'id, user_id, title, author, cover_url, page_count, publish_year, status, rating, date_started, date_finished, note, source, created_at, open_library_id'
  const load = (extra: string) =>
    supabase
      .from('personal_books')
      .select(columns + extra)
      .eq('user_id', memberId)
      .limit(2000)
  const [first, { data: club }, { data: others }, { data: profiles }] = await Promise.all([
    load(', synopsis, genre'),
    supabase.from('books').select('title, author, status, date_started, created_at'),
    // What everyone else has read, for the shared-shelf page of the reader card.
    supabase
      .from('personal_books')
      .select('id, user_id, title, author, rating, status, open_library_id')
      .neq('user_id', memberId)
      .limit(5000),
    supabase.from('profiles').select('id, display_name'),
  ])
  // Before the synopsis and genre columns exist, carry on without them.
  const { data, error } = first.error ? await load('') : first
  if (error) return null

  // A book read with the club lives in the club's history, not here.
  const books = withoutClubReads(
    (data as unknown as PersonalBook[] | null) ?? [],
    (club as ClubRead[] | null) ?? []
  )
  if (books.length === 0 && !isMe) return null
  const read = books.filter((b) => b.status === 'read').length
  const reading = books.length - read

  return (
    <section id="personals">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="section-title">{isMe ? 'Your personals' : `${firstName}’s personals`}</h2>
        <p className="text-sm text-stone-500">
          {books.length > 0 &&
            `${[read > 0 ? `${read} finished` : '', reading > 0 ? `${reading} on the go` : '']
              .filter(Boolean)
              .join(', ')}`}
        </p>
      </div>
      <PersonalShelf books={books} isOwner={isMe} today={todayStr()} />
      <PersonalStats
        books={books}
        isMe={isMe}
        others={(others as OtherBook[] | null) ?? []}
        names={Object.fromEntries(
          ((profiles as { id: string; display_name: string }[] | null) ?? []).map((p) => [
            p.id,
            p.display_name,
          ])
        )}
      />
    </section>
  )
}
