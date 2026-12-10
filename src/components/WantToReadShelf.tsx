'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

export type ShelfItem = {
  id: string
  votes: number
  /** When it was suggested, as an ISO date. */
  added: string
  pages: number | null
  title: string
  author: string | null
  /** The book's card, already drawn by the page. */
  node: ReactNode
}

const SORTS = {
  wanted: 'Most wanted',
  newest: 'Recently added',
  shortest: 'Shortest first',
  longest: 'Longest first',
  title: 'Title',
  author: 'Author',
} as const
type Sort = keyof typeof SORTS

const STORAGE_KEY = 'bookclub-want-sort'
const CHANGED = 'bookclub-want-sort-changed'

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function savedSort(): Sort {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved && saved in SORTS ? (saved as Sort) : 'wanted'
  } catch {
    return 'wanted'
  }
}

// "The Dispossessed" files under D.
const fileAs = (title: string) => title.replace(/^(the|a|an)\s+/i, '')
// "Ursula K. Le Guin" files under Guin: near enough for a short list.
const surname = (author: string | null) => author?.trim().split(/\s+/).pop() ?? ''

const newest = (a: ShelfItem, b: ShelfItem) => b.added.localeCompare(a.added)
// Books with no page count go last whichever way the pages are sorted.
const byPages = (direction: 1 | -1) => (a: ShelfItem, b: ShelfItem) =>
  a.pages === null || b.pages === null
    ? Number(a.pages === null) - Number(b.pages === null) || newest(a, b)
    : direction * (a.pages - b.pages)

const ORDER: Record<Sort, (a: ShelfItem, b: ShelfItem) => number> = {
  wanted: (a, b) => b.votes - a.votes || newest(a, b),
  newest,
  shortest: byPages(1),
  longest: byPages(-1),
  title: (a, b) =>
    fileAs(a.title).localeCompare(fileAs(b.title), undefined, { sensitivity: 'base' }),
  author: (a, b) =>
    Number(!a.author) - Number(!b.author) ||
    surname(a.author).localeCompare(surname(b.author), undefined, { sensitivity: 'base' }) ||
    fileAs(a.title).localeCompare(fileAs(b.title)),
}

/** The Want to Read shelf, with a "Sort by" menu that remembers your choice. */
export default function WantToReadShelf({ items }: { items: ShelfItem[] }) {
  const sort = useSyncExternalStore<Sort>(subscribe, savedSort, () => 'wanted')
  const sorted = [...items].sort(ORDER[sort])

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-stone-500">
          {items.length} {items.length === 1 ? 'book' : 'books'}
        </p>
        <label className="flex items-center gap-2 text-sm font-bold text-stone-600">
          Sort by
          <select
            value={sort}
            onChange={(e) => {
              try {
                localStorage.setItem(STORAGE_KEY, e.target.value)
              } catch {
                // Private browsing: the choice just won't be remembered.
              }
              window.dispatchEvent(new Event(CHANGED))
            }}
            className="input w-auto py-1.5 pr-8 font-bold"
          >
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {sorted.map((item, index) => (
          // The last two of each row of five open their hover card leftwards.
          <li
            key={item.id}
            data-flip={index % 5 >= 3 ? '' : undefined}
            className="group/item flex flex-col"
          >
            {item.node}
          </li>
        ))}
      </ul>
    </div>
  )
}
