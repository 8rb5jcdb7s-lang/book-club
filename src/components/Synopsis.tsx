'use client'

import { useLayoutEffect, useRef, useState } from 'react'

/**
 * A book's synopsis: the first few lines are always showing, with a button
 * to open up the rest when there is more.
 */
export default function Synopsis({ text }: { text: string }) {
  const body = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)

  // The button only appears when the clamp is actually hiding something.
  useLayoutEffect(() => {
    const el = body.current
    if (!el || expanded) return
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [expanded, text])

  return (
    <div className="text-sm text-stone-600">
      <p className="font-medium text-stone-700">Synopsis</p>
      <p
        ref={body}
        id="synopsis-text"
        className={`mt-1.5 max-w-prose leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line ${
          expanded ? '' : 'line-clamp-6'
        }`}
      >
        {text}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-controls="synopsis-text"
          className="mt-1.5 font-extrabold text-accent hover:underline"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}
