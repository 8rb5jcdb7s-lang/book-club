import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import BackLink from '@/components/BackLink'
import FavoritesPicker, { type Candidate } from '@/components/FavoritesPicker'
import PersonalShelf from '@/components/PersonalShelf'
import { todayStr } from '@/lib/dates'
import { resolveFavorites, type Favorite } from '@/lib/favorites'
import type { PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import type { Book, RatingNote } from '@/lib/types'

export const metadata: Metadata = { title: 'Your favorites' }

/** Choosing your five: everything you've read, the club's and your own. */
export default async function FavoritesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) redirect('/login')

  const [
    { data: favoriteRows, error },
    { data: clubRows },
    { data: personalRows },
    { data: mine },
  ] = await Promise.all([
    supabase.from('favorites').select('*').eq('user_id', user.id),
    supabase.from('books').select('*').in('status', ['finished', 'reading']),
    supabase.from('personal_books').select('*').eq('user_id', user.id).limit(5000),
    supabase.from('ratings_notes').select('*').eq('user_id', user.id),
  ])
  const club = (clubRows as Book[] | null) ?? []
  const personals = (personalRows as PersonalBook[] | null) ?? []
  const favorites = resolveFavorites((favoriteRows as Favorite[] | null) ?? [], club, personals)
  const myScore = new Map(
    ((mine as RatingNote[] | null) ?? [])
      .filter((r) => r.rating !== null)
      .map((r) => [r.book_id, r.rating as number])
  )

  // Best-loved first: the club's scores are out of ten, Personals out of five stars.
  const candidates: (Candidate & { weight: number })[] = [
    ...club
      .filter((b) => b.status === 'finished')
      .map((b) => ({
        key: `club:${b.id}`,
        kind: 'club' as const,
        id: b.id,
        title: b.title,
        author: b.author,
        cover_url: b.cover_url,
        rating: myScore.has(b.id) ? `${myScore.get(b.id)}/10` : null,
        weight: (myScore.get(b.id) ?? 0) / 10,
      })),
    ...personals
      .filter((b) => b.status === 'read')
      .map((b) => ({
        key: `personal:${b.id}`,
        kind: 'personal' as const,
        id: b.id,
        title: b.title,
        author: b.author,
        cover_url: b.cover_url,
        rating: b.rating ? '★'.repeat(Math.round(b.rating)) : null,
        weight: (b.rating ?? 0) / 5,
      })),
  ].sort((a, b) => b.weight - a.weight || a.title.localeCompare(b.title))

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <BackLink href={`/members/${user.id}`}>Your profile</BackLink>
      <h1 className="page-title">
        <span aria-hidden="true" className="text-rose-500">
          ♥
        </span>{' '}
        Your favorites
      </h1>
      {error ? (
        <p className="panel px-4 py-3 text-sm text-stone-700">
          Favorites aren’t switched on yet: the favorites table needs adding in Supabase first.
        </p>
      ) : candidates.length === 0 ? (
        <div className="space-y-4">
          <p className="panel px-4 py-3 text-stone-700">
            You don’t have any finished books yet. Add the ones you love here: they go into your
            personals, and you can heart them straight after.
          </p>
          <PersonalShelf books={personals} isOwner today={todayStr()} />
        </div>
      ) : (
        <FavoritesPicker favorites={favorites} candidates={candidates} />
      )}
    </div>
  )
}
