'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { searchBooks, type BookMatch } from '@/lib/bookApi'

/**
 * A title box that searches as you type and lists the matching books, cover
 * and author included, so the right one is picked rather than guessed.
 */
export default function BookSearch({
  value,
  onChange,
  onPick,
  onUseTyped,
  busy = false,
  id,
  name,
  placeholder = 'Book title',
  autoFocus = false,
  required = false,
  searchOnType = true,
  typedLabel,
}: {
  value: string
  onChange: (value: string) => void
  /** Someone chose a book from the list. */
  onPick: (match: BookMatch) => void
  /** Someone chose to keep exactly what they typed. Omit to hide that row. */
  onUseTyped?: () => void
  /** The parent is saving or loading details; the box locks meanwhile. */
  busy?: boolean
  id: string
  name?: string
  placeholder?: string
  autoFocus?: boolean
  required?: boolean
  /** False = only search when asked to (Enter or the button), for edit forms. */
  searchOnType?: boolean
  typedLabel?: (typed: string) => string
}) {
  const listId = useId()
  const [matches, setMatches] = useState<BookMatch[] | null>(null)
  // 'more' = the quick results are showing while the slower search finishes.
  const [state, setState] = useState<'idle' | 'loading' | 'more' | 'error'>('idle')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrapper = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function cancelPending() {
    if (timer.current) clearTimeout(timer.current)
    request.current?.abort()
  }

  async function search(query: string) {
    cancelPending()
    const controller = new AbortController()
    request.current = controller
    setState('loading')
    setOpen(true)
    try {
      const found = await searchBooks(query, controller.signal, (early) => {
        if (controller.signal.aborted) return
        setMatches(early)
        setActive(0)
        setState('more')
      })
      if (controller.signal.aborted) return
      // If the list was already showing, keep the highlighted book
      // highlighted when the fuller results reorder it.
      setMatches((shown) => {
        setActive((i) => {
          const key = shown?.[i]?.key
          const at = key ? found.findIndex((m) => m.key === key) : -1
          return at === -1 ? 0 : at
        })
        return found
      })
      setState('idle')
    } catch {
      if (controller.signal.aborted) return
      setMatches([])
      setState('error')
    }
  }

  function handleChange(next: string) {
    onChange(next)
    cancelPending()
    if (next.trim().length < 3) {
      setOpen(false)
      setMatches(null)
      setState('idle')
      return
    }
    if (searchOnType) timer.current = setTimeout(() => search(next), 220)
  }

  function close() {
    cancelPending()
    setOpen(false)
    setState('idle')
  }

  function pick(match: BookMatch) {
    close()
    setMatches(null)
    onPick(match)
  }

  function keepTyped() {
    close()
    setMatches(null)
    onUseTyped?.()
  }

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => cancelPending, [])

  const typed = value.trim()
  // The last row keeps what was typed; it sits after the matches.
  const rowCount = (matches?.length ?? 0) + (onUseTyped ? 1 : 0)

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (open && matches && matches.length + (onUseTyped ? 1 : 0) > 0) {
        if (active < matches.length) pick(matches[active])
        else if (onUseTyped) keepTyped()
      } else if (typed.length >= 2) {
        search(typed)
      }
      return
    }
    if (!open || rowCount === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % rowCount)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i - 1 + rowCount) % rowCount)
    }
  }

  return (
    <div ref={wrapper} className="relative min-w-0 flex-1">
      <div className="flex gap-2">
        <input
          id={id}
          name={name}
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => matches && setOpen(true)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          required={required}
          readOnly={busy}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          className="input min-w-0 flex-1"
        />
        <button
          type="button"
          onClick={() => search(typed)}
          disabled={busy || state === 'loading' || typed.length < 2}
          className="btn btn-secondary shrink-0"
        >
          {busy ? 'Adding…' : state === 'loading' ? 'Searching…' : 'Search'}
        </button>
      </div>

      {open && (
        <ul
          id={listId}
          role="listbox"
          className="rise-in absolute inset-x-0 top-full z-30 mt-2 max-h-[26rem] overflow-y-auto rounded-3xl border-2 border-ink bg-white p-1.5 shadow-[0_5px_0_0_var(--color-ink)]"
        >
          {state === 'loading' && (
            <li className="px-3 py-3 text-sm text-stone-500">Searching…</li>
          )}
          {matches?.map((match, i) => (
            <li key={match.key} role="option" aria-selected={i === active}>
              <button
                type="button"
                onClick={() => pick(match)}
                onMouseEnter={() => setActive(i)}
                className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left ${
                  i === active ? 'bg-amber-100' : ''
                }`}
              >
                <span className="flex h-[54px] w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border-2 border-ink bg-stone-100">
                  {match.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={match.thumbUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-[9px] font-bold text-stone-400">no cover</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 font-serif text-sm leading-snug font-semibold text-ink">
                    {match.title}
                  </span>
                  <span className="block truncate text-xs text-stone-500">
                    {[match.author ?? 'Unknown author', match.year].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {state === 'more' && (
            <li className="px-3 py-1.5 text-xs font-bold text-stone-400">Looking for more…</li>
          )}
          {matches && matches.length === 0 && state !== 'more' && (
            <li className="px-3 py-2.5 text-sm text-stone-500">
              {state === 'error'
                ? 'The search didn’t respond. Try again in a moment.'
                : 'No books found. Try adding the author’s name.'}
            </li>
          )}
          {matches && onUseTyped && typed && (
            <li role="option" aria-selected={active === matches.length}>
              <button
                type="button"
                onClick={keepTyped}
                onMouseEnter={() => setActive(matches.length)}
                className={`mt-1 w-full rounded-2xl border-t-2 border-dashed border-stone-200 px-3 py-2.5 text-left text-sm font-bold text-stone-600 ${
                  active === matches.length ? 'bg-amber-100 text-ink' : ''
                }`}
              >
                {typedLabel ? typedLabel(typed) : `None of these: just use “${typed}”`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
