'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import BookCover from '@/components/BookCover'

export type PopoverBook = {
  id: string
  title: string
  author: string | null
  cover_url: string | null
}

const COVER_W = 56
const GAP = 10
const PADDING = 14
const MAX_COVERS = 10
// A little tilt per cover so the pile looks dealt, not gridded.
const TILTS = [-4, 3, -2, 4, -3, 2, -4, 3, -2, 4]

type Placement = { left: number; top?: number; bottom?: number; width: number; arrow: number }

/**
 * Wraps part of a chart (a bar, a row, a number). Hovering, focusing or
 * tapping it pops up the covers of the books behind that figure, each one a
 * link to the book.
 */
export default function CoverPopover({
  as: Tag = 'div',
  books,
  title,
  hrefBase = '/books',
  passThrough = false,
  className = '',
  children,
}: {
  as?: 'div' | 'li' | 'span'
  books: PopoverBook[]
  /** What the covers have in common, e.g. the genre or month. */
  title: string
  /** Where each cover leads: the club's book pages unless told otherwise. */
  hrefBase?: string
  /**
   * For rows packed close together (a histogram): the pop-up lets the pointer
   * through and closes at once, so sweeping down the rows flips from one to
   * the next without the pop-up getting in the way. Its covers aren't
   * clickable then; the rows themselves are the thing to explore.
   */
  passThrough?: boolean
  className?: string
  children: React.ReactNode
}) {
  const [placement, setPlacement] = useState<Placement | null>(null)
  const wrapper = useRef<HTMLElement | null>(null)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const open = placement !== null

  const shown = books.slice(0, MAX_COVERS)
  const extra = books.length - shown.length

  function show() {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    if (open || !wrapper.current || books.length === 0) return
    // A column in a bar chart is as tall as the chart; its bar (marked with
    // data-popover-anchor) is what the popover should sit on.
    const anchor = wrapper.current.querySelector('[data-popover-anchor]') ?? wrapper.current
    const rect = anchor.getBoundingClientRect()
    const viewportW = document.documentElement.clientWidth
    const columns = Math.min(shown.length, viewportW < 420 ? 4 : 5)
    const rows = Math.ceil(shown.length / columns)
    // +4 for the popover's own border; wide enough for the heading either way.
    const width = Math.max(200, columns * COVER_W + (columns - 1) * GAP + PADDING * 2 + 4)
    const height = rows * (COVER_W * 1.5 + GAP) + 64
    const center = rect.left + rect.width / 2
    const left = Math.max(8, Math.min(center - width / 2, viewportW - width - 8))
    const above = rect.top > height + 16
    setPlacement({
      left,
      width,
      arrow: Math.max(18, Math.min(center - left, width - 18)),
      ...(above ? { bottom: window.innerHeight - rect.top + 10 } : { top: wrapper.current.getBoundingClientRect().bottom + 10 }),
    })
  }

  function hideSoon() {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    // A short grace period, so the pointer can travel from the bar to a cover.
    closeTimer.current = setTimeout(() => setPlacement(null), passThrough ? 0 : 140)
  }

  // The popover is pinned to where the bar was when it opened, so it closes
  // when the page moves, on Escape, or on a tap anywhere else.
  useEffect(() => {
    if (!open) return
    const close = () => setPlacement(null)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    const onPointer = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) close()
    }
    window.addEventListener('scroll', close, { passive: true, capture: true })
    window.addEventListener('resize', close)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('scroll', close, { capture: true })
      window.removeEventListener('resize', close)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
  }, [])

  const interactive = books.length > 0

  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        wrapper.current = node
      }}
      className={`${className} ${interactive ? 'cursor-pointer outline-offset-4' : ''}`}
      data-open={open || undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? `${title}: show the ${books.length === 1 ? 'book' : `${books.length} books`}` : undefined}
      onMouseEnter={show}
      onMouseLeave={hideSoon}
      onFocus={show}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) hideSoon()
      }}
      onClick={show}
    >
      {children}
      {placement && (
        <span
          role="tooltip"
          className={`cover-popover fixed z-50 block cursor-default ${passThrough ? 'pointer-events-none' : ''} rounded-3xl border-2 border-ink bg-white text-left shadow-[0_5px_0_0_var(--color-ink)]`}
          style={{
            left: placement.left,
            top: placement.top,
            bottom: placement.bottom,
            width: placement.width,
            padding: PADDING,
            transformOrigin: `${placement.arrow}px ${placement.top === undefined ? '100%' : '0%'}`,
          }}
        >
          <span className="mb-2.5 flex items-baseline justify-between gap-2">
            <span className="truncate font-serif text-sm font-semibold text-ink">{title}</span>
            <span className="shrink-0 text-[11px] font-bold text-stone-500 tabular-nums">
              {books.length} {books.length === 1 ? 'book' : 'books'}
            </span>
          </span>
          <span className="flex flex-wrap" style={{ gap: GAP }}>
            {shown.map((book, i) => (
              <Link
                key={book.id}
                href={`${hrefBase}/${book.id}`}
                title={book.title}
                className="cover-pop block transition-transform duration-150 hover:z-10 hover:[transform:translateY(-4px)_scale(1.12)]"
                style={
                  {
                    width: COVER_W,
                    '--tilt': `${TILTS[i % TILTS.length]}deg`,
                    animationDelay: `${40 + i * 45}ms`,
                  } as React.CSSProperties
                }
              >
                <BookCover
                  coverUrl={book.cover_url}
                  title={book.title}
                  author={book.author}
                  className="aspect-[2/3] w-full"
                />
              </Link>
            ))}
          </span>
          {extra > 0 && (
            <span className="mt-2 block text-[11px] font-bold text-stone-500">
              and {extra} more
            </span>
          )}
        </span>
      )}
    </Tag>
  )
}
