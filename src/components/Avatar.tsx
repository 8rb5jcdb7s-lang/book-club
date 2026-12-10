import Image from 'next/image'
import Link from 'next/link'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
  return name.trim().slice(0, 2).toUpperCase()
}

// Stable pastel per person so initials-only avatars are still tell-apart-able.
const COLORS = [
  'bg-amber-100 text-amber-800',
  'bg-emerald-100 text-emerald-800',
  'bg-sky-100 text-sky-800',
  'bg-rose-100 text-rose-800',
  'bg-violet-100 text-violet-800',
  'bg-lime-100 text-lime-800',
]

function colorFor(name: string): string {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return COLORS[hash % COLORS.length]
}

/** Photos in the site's own avatars bucket; anything else is shown as it is. */
function isUploadedPhoto(url: string): boolean {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\//.test(url)
}

export default function Avatar({
  name,
  url,
  size = 8,
  tooltip,
  showTooltip = true,
  sticker = false,
  profileId,
}: {
  name: string
  url?: string | null
  /** Tailwind spacing units (8 = 2rem = 32px). */
  size?: number
  tooltip?: string
  showTooltip?: boolean
  /** Adds a white edge inside the outline so it stands out on top of a picture. */
  sticker?: boolean
  /** Makes the picture a link to that member's profile page. */
  profileId?: string | null
}) {
  const dimension = size * 4
  const outline = sticker ? 'border-2 border-white ring-2 ring-ink' : 'ring-2 ring-ink'
  const style = { width: dimension, height: dimension, fontSize: Math.max(9, dimension * 0.38) }

  const picture = (
    <>
      {url ? (
        // The member's initials sit underneath, so the circle is never blank
        // while the photo is on its way.
        <span
          className={`relative inline-flex items-center justify-center overflow-hidden rounded-full font-semibold ${outline} ${colorFor(name)}`}
          style={style}
        >
          <span aria-hidden="true">{initials(name)}</span>
          {isUploadedPhoto(url) ? (
            // Uploaded photos are 400px; this hands the browser a copy sized
            // for the circle (a few KB) from the site's own address.
            <Image
              src={url}
              alt={name}
              width={dimension}
              height={dimension}
              sizes={`${dimension}px`}
              loading="eager"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={name}
              width={dimension}
              height={dimension}
              className="absolute inset-0 h-full w-full object-cover"
              decoding="async"
            />
          )}
        </span>
      ) : (
        <span
          className={`inline-flex items-center justify-center rounded-full font-semibold ${outline} ${colorFor(name)}`}
          style={style}
          aria-label={name}
        >
          {initials(name)}
        </span>
      )}
      {showTooltip && (
        <span className="tooltip bottom-full left-1/2 mb-1.5 -translate-x-1/2 group-hover/avatar:opacity-100">
          {tooltip ?? name}
        </span>
      )}
    </>
  )
  const wrapperClass = 'group/avatar relative inline-flex shrink-0 hover:z-10'

  if (profileId) {
    return (
      <Link
        href={`/members/${profileId}`}
        aria-label={`${name}’s profile`}
        className={`${wrapperClass} rounded-full transition-transform hover:scale-110`}
      >
        {picture}
      </Link>
    )
  }
  return <span className={wrapperClass}>{picture}</span>
}
