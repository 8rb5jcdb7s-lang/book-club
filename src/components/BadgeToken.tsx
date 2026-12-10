import type { Badge } from '@/lib/funStats'

/**
 * A badge as a small round token. Resting the mouse on it (or focusing it)
 * shows what the badge is and what earned it.
 */
export default function BadgeToken({ badge, small = false }: { badge: Badge; small?: boolean }) {
  return (
    <span className="group/badge relative inline-flex" tabIndex={0}>
      <span
        className={`flex items-center justify-center rounded-full border-2 border-ink bg-sun transition-transform group-hover/badge:-translate-y-0.5 ${
          small ? 'size-7 text-sm' : 'size-9 text-lg shadow-[0_2px_0_0_var(--color-ink)]'
        }`}
      >
        <span aria-hidden>{badge.emoji}</span>
      </span>
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full -left-1 z-40 mb-2 w-48 rounded-xl border-2 border-ink bg-white p-2 text-left text-xs leading-snug font-normal text-stone-600 opacity-0 shadow-[0_3px_0_0_var(--color-ink)] transition-opacity group-hover/badge:visible group-hover/badge:opacity-100 group-focus/badge:visible group-focus/badge:opacity-100"
      >
        <span className="block font-extrabold text-ink">{badge.name}</span>
        {badge.detail ?? badge.how}
      </span>
    </span>
  )
}
