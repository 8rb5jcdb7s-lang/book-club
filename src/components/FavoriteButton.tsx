'use client'

import HeartIcon from '@/components/HeartIcon'
import Link from 'next/link'
import { useOptimistic, useState, useTransition } from 'react'
import { toggleFavorite } from '@/lib/actions/favorites'

/** The heart under a book's cover: one of your five favourites, or not. */
export default function FavoriteButton({
  target,
  favorited,
}: {
  target: { bookId?: string; personalBookId?: string }
  favorited: boolean
}) {
  const [on, setOn] = useOptimistic(favorited)
  const [isPending, startTransition] = useTransition()
  const [problem, setProblem] = useState<{ text: string; full: boolean } | null>(null)

  return (
    <>
      <button
        type="button"
        aria-pressed={on}
        disabled={isPending}
        title={on ? 'One of your favorites' : 'Add to your favorites'}
        onClick={() =>
          startTransition(async () => {
            setOn(!on)
            const result = await toggleFavorite(target)
            setProblem(result?.error ? { text: result.error, full: Boolean(result.full) } : null)
          })
        }
        className={`btn ${on ? 'bg-rose-100 hover:bg-rose-200' : 'btn-secondary'}`}
      >
        <HeartIcon filled={on} />
        Favorite
      </button>
      {problem && (
        <p role="alert" className="w-full text-sm text-red-600">
          {problem.text}{' '}
          {problem.full && (
            <Link href="/favorites" className="font-bold underline">
              Choose your five
            </Link>
          )}
        </p>
      )}
    </>
  )
}
