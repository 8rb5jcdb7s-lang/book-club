'use client'

import { useEffect, useRef, useState, ViewTransition } from 'react'
import { sharperCoverUrl, sizedCoverUrl, type CoverSize } from '@/lib/covers'

// Every cover is shown in the same 2:3 shape. Images close to that shape fill it; anything squarer or taller is
// shown whole over a blurred copy of itself, so nothing gets cropped.
const FRAME_RATIO = 2 / 3
const RATIO_TOLERANCE = 0.09

// How long a cover in view may take before its download is restarted.
const STALL_MS = 7000
const STALL_RETRIES = 2

// Cloth-bound colours for books with no cover image, chosen by title so a
// book always gets the same one.
const CLOTH = [
  { background: '#9a3412', ink: '#fde68a' },
  { background: '#166534', ink: '#fef3c7' },
  { background: '#1d4ed8', ink: '#fde68a' },
  { background: '#6b21a8', ink: '#fbcfe8' },
  { background: '#0f766e', ink: '#fef9c3' },
  { background: '#57534e', ink: '#fcd34d' },
  { background: '#be123c', ink: '#ffe4e6' },
]

function clothFor(title: string) {
  let hash = 0
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return CLOTH[hash % CLOTH.length]
}

function GeneratedCover({ title, author }: { title: string; author: string | null }) {
  const cloth = clothFor(title)
  return (
    <span
      className="flex h-full w-full p-[7%] [container-type:inline-size]"
      style={{ backgroundColor: cloth.background, color: cloth.ink }}
    >
      <span
        className="flex h-full w-full flex-col items-center justify-center gap-[6cqw] rounded-[6%] border-2 px-[6cqw] text-center"
        style={{ borderColor: `${cloth.ink}55` }}
      >
        <span className="line-clamp-5 font-serif text-[13cqw] leading-[1.15] font-semibold [overflow-wrap:anywhere]">
          {title}
        </span>
        {author && (
          <span className="line-clamp-2 text-[8cqw] leading-tight font-bold tracking-wide uppercase opacity-80">
            {author}
          </span>
        )}
      </span>
    </span>
  )
}

/**
 * A book cover shown as a sticker: the cover art exactly as it is, inside a
 * thin white die-cut edge, a rounded ink outline and a small flat shadow.
 * Nothing is drawn over the picture itself.
 *
 * Size it with `className` (a 2:3 box, e.g. `aspect-[2/3] w-40`). The edge
 * and shadow scale with the cover, so it looks the same large or small.
 */
export default function BookCover({
  coverUrl,
  title,
  author,
  className = '',
  size = 'md',
  transitionName,
  whole = false,
}: {
  coverUrl: string | null
  title: string
  author: string | null
  className?: string
  /** How big it's shown: a small thumbnail, a shelf cover, or the large one. */
  size?: CoverSize
  /** Give the same name on two pages and the cover glides between them. */
  transitionName?: string
  /** Never trim the picture to fill the frame; for tiny thumbnails, where the edge takes up more of the box. */
  whole?: boolean
}) {
  const [failed, setFailed] = useState<string[]>([])
  const [measuredOdd, setOddShape] = useState(false)
  const oddShape = whole || measuredOdd

  // Ask for a right-sized copy; if that one won't load, fall back to the original.
  const sized = coverUrl ? sizedCoverUrl(coverUrl, size) : null
  const original = coverUrl ? sharperCoverUrl(coverUrl) : null
  const src = [sized, original].find((url) => url !== null && !failed.includes(url)) ?? null
  const fail = (url: string) => setFailed((urls) => (urls.includes(url) ? urls : [...urls, url]))

  // A download that stalls part-way leaves half a picture on screen for good:
  // the browser neither finishes it nor reports an error. So once a cover is
  // in view, it gets a few seconds to arrive; then it's asked for afresh, and
  // after two tries the next source takes over.
  const imgRef = useRef<HTMLImageElement>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const img = imgRef.current
    if (!img || !src) return
    let timer: number | undefined
    const observer = new IntersectionObserver((entries) => {
      // Covers further down the page haven't begun loading yet.
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      timer = window.setTimeout(() => {
        if (img.complete) return
        if (attempt < STALL_RETRIES) setAttempt(attempt + 1)
        else setFailed((urls) => (urls.includes(src) ? urls : [...urls, src]))
      }, STALL_MS)
    })
    observer.observe(img)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [src, attempt])
  // How the cover hops when pointed at depends on how big it's drawn: small
  // ones are quick and springy, large ones slow and heavy. The numbers go on
  // the element holding the cover, so the badges pinned to it move in step.
  const frameRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const frame = frameRef.current
    const holder = frame?.parentElement
    if (!frame || !holder) return
    const weigh = () => {
      const width = frame.getBoundingClientRect().width
      if (!width) return
      const [share, swell, seconds] =
        width < 80
          ? [0.19, 1.05, 0.5]
          : width < 128
            ? [0.13, 1.04, 0.7]
            : width < 192
              ? [0.09, 1.03, 0.9]
              : [0.06, 1.02, 1.15]
      holder.style.setProperty('--cover-hop', `${Math.round(width * share)}px`)
      holder.style.setProperty('--cover-swell', String(swell))
      holder.style.setProperty('--cover-hop-time', `${seconds}s`)
    }
    weigh()
    const observer = new ResizeObserver(weigh)
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  // A fresh address makes the browser start the download over.
  const liveSrc = src && attempt > 0 ? `${src}${src.includes('?') ? '&' : '?'}try=${attempt}` : src

  const cover = (
    <div ref={frameRef} className={`book-cover relative [container-type:inline-size] ${className}`}>
      <span className="absolute inset-0 block rounded-[9%/6%] border-2 border-ink bg-white p-[2.2cqw] shadow-[2.4cqw_3.2cqw_0_0_var(--color-ink)]">
        <span className="relative block h-full w-full overflow-hidden rounded-[6.5%/4.3%] bg-stone-200">
          {src ? (
            <>
              {oddShape && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={src}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-125 object-cover opacity-80 blur-md"
                />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                key={liveSrc}
                src={liveSrc ?? undefined}
                alt={`Cover of ${title}`}
                loading="lazy"
                decoding="async"
                onError={() => fail(src)}
                onLoad={(e) => {
                  const { naturalWidth, naturalHeight } = e.currentTarget
                  // Open Library answers with a 1×1 blank image when it has no cover.
                  if (naturalWidth <= 1) {
                    fail(src)
                    return
                  }
                  setOddShape(
                    Math.abs(naturalWidth / naturalHeight - FRAME_RATIO) > RATIO_TOLERANCE
                  )
                }}
                className={`relative h-full w-full ${oddShape ? 'object-contain' : 'object-cover'}`}
              />
            </>
          ) : (
            <GeneratedCover title={title} author={author} />
          )}
        </span>
      </span>
    </div>
  )

  return transitionName ? (
    <ViewTransition name={transitionName} share="cover-morph">
      {cover}
    </ViewTransition>
  ) : (
    cover
  )
}
