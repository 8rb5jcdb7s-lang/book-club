/** Stars out of five as text: whole stars, with "½" after them for a half. */
export function starText(value: number): string {
  const halves = Math.round(value * 2)
  return '★'.repeat(Math.floor(halves / 2)) + (halves % 2 ? '½' : '')
}

/** Five stars, filled as far as the rating goes, to the nearest half. */
export default function Stars({ value, className = '' }: { value: number; className?: string }) {
  const shown = Math.max(0, Math.min(5, Math.round(value * 2) / 2))
  // The fill is measured against the stars themselves (the inner span), not
  // whatever box the page stretches this into.
  return (
    <span
      role="img"
      aria-label={`${shown} out of 5 stars`}
      className={`inline-block tracking-tight whitespace-nowrap ${className}`}
    >
      <span aria-hidden className="relative inline-block align-top text-stone-300">
        ★★★★★
        <span
          className="absolute inset-y-0 left-0 overflow-hidden text-amber-500"
          style={{ width: `${(shown / 5) * 100}%` }}
        >
          ★★★★★
        </span>
      </span>
    </span>
  )
}
