'use client'

import { useState } from 'react'

/** The reader card's pages: one shown at a time, picked from a row of tabs. */
export default function StatsPages({
  pages,
}: {
  pages: { label: string; content: React.ReactNode }[]
}) {
  const [index, setIndex] = useState(0)
  const current = pages[Math.min(index, pages.length - 1)]

  return (
    <>
      {pages.length > 1 && (
        <div
          role="tablist"
          aria-label="Reader stats"
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
        >
          {pages.map((page, i) => (
            <button
              key={page.label}
              type="button"
              role="tab"
              aria-selected={i === index}
              onClick={() => setIndex(i)}
              className={`btn btn-sm shrink-0 ${i === index ? 'bg-sun hover:bg-amber-400' : 'btn-secondary'}`}
            >
              {page.label}
            </button>
          ))}
        </div>
      )}
      <div role="tabpanel" className="space-y-5">
        {current.content}
      </div>
    </>
  )
}
