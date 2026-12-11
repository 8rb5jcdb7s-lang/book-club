'use client'

import { useEffect, useState } from 'react'
import { isCoverShaped, searchCovers, type CoverOption } from '@/lib/covers'

/** Lets the member pick from every cover we can find for the book. */
export default function CoverPicker({
  title,
  author,
  value,
  onChange,
  autoLoad = false,
}: {
  title: string
  author: string
  value: string
  onChange: (url: string) => void
  /** Look for covers straight away, without waiting for the button. */
  autoLoad?: boolean
}) {
  const [options, setOptions] = useState<CoverOption[] | null>(null)
  // Pictures that turned out not to be shaped like a book jacket (or failed to load).
  const [misshapen, setMisshapen] = useState<Set<string>>(new Set())
  const hide = (url: string) => setMisshapen((seen) => new Set(seen).add(url))
  // Editions in other languages stay out of the way unless asked for.
  const [otherLanguages, setOtherLanguages] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>(autoLoad ? 'loading' : 'idle')

  async function load() {
    if (!title.trim()) return
    setStatus('loading')
    try {
      // Apple's covers show at once; Open Library's join them when it answers.
      setOptions(await searchCovers(title, author || null, setOptions))
      setStatus('idle')
    } catch {
      setStatus('error')
    }
  }

  // Opened ready to choose from: look straight away.
  useEffect(() => {
    if (!autoLoad || !title.trim()) return
    let live = true
    searchCovers(title, author || null, (early) => live && setOptions(early)).then(
      (found) => {
        if (!live) return
        setOptions(found)
        setStatus('idle')
      },
      () => live && setStatus('error')
    )
    return () => {
      live = false
    }
    // Once, when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Covers on offer other than the one the book already has.
  const others = (options ?? []).filter(
    (o) => o.url !== value && !misshapen.has(o.url) && (otherLanguages || !o.foreign)
  ).length

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={load}
          disabled={status === 'loading' || !title.trim()}
          className="btn btn-secondary btn-sm"
        >
          {status === 'loading'
            ? 'Finding covers…'
            : options
              ? 'Search again'
              : value
                ? 'Change cover'
                : 'Choose a cover'}
        </button>
        {value && (
          <button type="button" onClick={() => onChange('')} className="btn btn-ghost btn-sm">
            Remove cover
          </button>
        )}
        {!title.trim() && <span className="text-xs text-stone-500">Enter a title first.</span>}
      </div>

      {status === 'error' && (
        <p className="mt-2 text-xs text-red-600">
          Couldn&apos;t reach the cover sources. Try again.
        </p>
      )}

      {options && options.length > 0 && (
        <>
          <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {options.map((option) => {
              const selected = option.url === value
              if (misshapen.has(option.url) && !selected) return null
              if (option.foreign && !otherLanguages && !selected) return null
              return (
                <li key={option.url}>
                  <button
                    type="button"
                    onClick={() => onChange(option.url)}
                    title={option.label}
                    aria-pressed={selected}
                    className={`block w-full overflow-hidden rounded-xl bg-stone-100 transition-shadow ${
                      selected
                        ? 'ring-3 ring-amber-500'
                        : 'ring-1 ring-stone-300 hover:ring-2 hover:ring-stone-500'
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={option.thumb}
                      alt={option.label}
                      onLoad={(e) => {
                        const img = e.currentTarget
                        if (!isCoverShaped(img.naturalWidth, img.naturalHeight)) hide(option.url)
                      }}
                      onError={() => hide(option.url)}
                      className="aspect-[2/3] w-full object-cover"
                    />
                  </button>
                  <span className="mt-1 block text-center text-[10px] text-stone-500">
                    {option.source}
                  </span>
                </li>
              )
            })}
          </ul>
          {!otherLanguages && options.some((o) => o.foreign && !misshapen.has(o.url)) && (
            <button
              type="button"
              onClick={() => setOtherLanguages(true)}
              className="btn btn-ghost btn-sm mt-2"
            >
              Show editions in other languages
            </button>
          )}
        </>
      )}

      {status === 'loading' && (
        <p role="status" className="mt-3 flex items-center gap-2 text-xs font-bold text-stone-500">
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-ink motion-reduce:animate-none"
          />
          {options && options.length > 0 ? 'Looking for more covers…' : 'Looking for covers…'}
        </p>
      )}

      {status === 'idle' && options && others === 0 && (
        <p role="status" className="mt-3 text-xs font-bold text-stone-500">
          {value
            ? 'No other covers found for this book.'
            : 'No covers found. Check the title and author.'}
        </p>
      )}
    </div>
  )
}
