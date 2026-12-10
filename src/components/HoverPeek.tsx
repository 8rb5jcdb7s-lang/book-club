import { cleanSynopsis } from '@/lib/synopsis'

/**
 * A small card of details that appears beside a cover when a mouse rests on
 * it (wide screens only; phones tap straight through). Put it inside an
 * element with `group/shelf relative`.
 */
export default function HoverPeek({
  title,
  author,
  facts,
  synopsis,
  flip = false,
}: {
  title: string
  author: string | null
  /** Short lines such as "Picked by Sam" or "320 pages". */
  facts: string[]
  synopsis: string | null
  /**
   * Open to the left instead, for covers near the right edge. 'auto' follows
   * a `group/item` ancestor that carries `data-flip`.
   */
  flip?: boolean | 'auto'
}) {
  const blurb = cleanSynopsis(synopsis)
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none invisible absolute top-0 z-40 hidden w-64 rounded-2xl border-2 border-ink bg-white p-3 text-left opacity-0 shadow-[0_4px_0_0_var(--color-ink)] transition-opacity delay-300 duration-150 group-hover/shelf:visible group-hover/shelf:opacity-100 lg:block ${
        flip === 'auto'
          ? 'left-full ml-3 group-data-[flip]/item:right-full group-data-[flip]/item:left-auto group-data-[flip]/item:mr-3 group-data-[flip]/item:ml-0'
          : flip
            ? 'right-full mr-3'
            : 'left-full ml-3'
      }`}
    >
      <span className="block font-serif leading-snug font-semibold text-ink">{title}</span>
      {author && <span className="block text-sm text-stone-600">by {author}</span>}
      {facts.length > 0 && (
        <span className="mt-1.5 block text-xs font-bold text-stone-500">{facts.join(' · ')}</span>
      )}
      {blurb && (
        <span className="mt-2 line-clamp-5 text-xs leading-relaxed text-stone-600">
          {blurb}
        </span>
      )}
    </span>
  )
}
