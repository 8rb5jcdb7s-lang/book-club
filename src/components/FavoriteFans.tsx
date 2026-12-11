import Link from 'next/link'
import Avatar from '@/components/Avatar'
import FavoriteNote from '@/components/FavoriteNote'

export type Fan = {
  favoriteId: string
  userId: string
  name: string
  avatarUrl: string | null
  note: string | null
}

/**
 * On a book's page: who counts it among their five favourites and why. Your
 * own entry is the box where you write why you loved it.
 */
export default function FavoriteFans({ fans, myId }: { fans: Fan[]; myId: string | null }) {
  if (fans.length === 0) return null
  const mineFirst = [...fans].sort(
    (a, b) => Number(b.userId === myId) - Number(a.userId === myId) || a.name.localeCompare(b.name)
  )
  return (
    <section>
      <h2 className="section-title mb-3">
        <span aria-hidden="true" className="text-rose-500">
          ♥
        </span>{' '}
        A favorite
      </h2>
      <ul className="card divide-y-2 divide-stone-100 px-5 sm:px-6">
        {mineFirst.map((fan) => (
          <li key={fan.favoriteId} className="space-y-2 py-4">
            <Link
              href={`/members/${fan.userId}`}
              className="flex items-center gap-2 text-sm font-extrabold text-ink hover:underline"
            >
              <Avatar name={fan.name} url={fan.avatarUrl} size={8} showTooltip={false} />
              {fan.userId === myId ? 'One of your five' : `One of ${fan.name}’s five`}
            </Link>
            {fan.userId === myId ? (
              <FavoriteNote favoriteId={fan.favoriteId} note={fan.note} />
            ) : (
              fan.note && (
                <p className="leading-relaxed whitespace-pre-line text-stone-700">{fan.note}</p>
              )
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
