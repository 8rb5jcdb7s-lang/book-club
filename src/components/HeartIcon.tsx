/**
 * The favourites heart, drawn like the rest of the site's stickers: a wide
 * heart with an ink outline, filled when the book is a favourite.
 */
export default function HeartIcon({
  filled = true,
  className = 'size-[1.1em]',
}: {
  filled?: boolean
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 24 22"
      aria-hidden="true"
      className={`inline-block shrink-0 align-[-0.15em] ${className}`}
    >
      <path
        d="M12 20.2C5.6 15.4 1.6 11.6 1.6 7.2 1.6 4 4.1 1.6 7.1 1.6c1.9 0 3.7 1 4.9 2.6 1.2-1.6 3-2.6 4.9-2.6 3 0 5.5 2.4 5.5 5.6 0 4.4-4 8.2-10.4 13Z"
        fill={filled ? '#fb7185' : '#ffffff'}
        stroke="var(--color-ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}
