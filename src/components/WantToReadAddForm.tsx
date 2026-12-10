'use client'

import { useState, useTransition } from 'react'
import BookSearch from '@/components/BookSearch'
import { addBookToList } from '@/lib/actions/books'
import type { BookMatch } from '@/lib/bookApi'

/** Search for a book, pick the right one from the list, and it's added. */
import { toast } from '@/lib/toast'

export default function WantToReadAddForm() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)

  function add(match: BookMatch | null) {
    const typed = title.trim()
    if (!match && !typed) return
    setMessage(null)
    startTransition(async () => {
      const result = await addBookToList(match ? { match } : { title: typed })
      if (result?.error) {
        setMessage({ text: result.error, isError: true })
        return
      }
      setMessage({ text: `Added “${match?.title ?? typed}” to the list.`, isError: false })
      setTitle('')
      toast(`Added “${match?.title ?? typed}”`)
    })
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          requestAnimationFrame(() => document.getElementById('want-title')?.focus())
        }}
        className="btn btn-secondary btn-sm"
      >
        + Add a book
      </button>
    )
  }

  return (
    <div className="card relative z-20 p-4">
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label="Close"
        className="absolute top-2 right-3 text-xl leading-none font-bold text-stone-400 hover:text-ink"
      >
        ×
      </button>
      <label htmlFor="want-title" className="label">
        Add a book to the list
      </label>
      <BookSearch
        id="want-title"
        value={title}
        onChange={setTitle}
        onPick={(match) => add(match)}
        onUseTyped={() => add(null)}
        typedLabel={(typed) => `None of these: add “${typed}” without details`}
        busy={isPending}
        placeholder="Start typing a title…"
      />
      {message ? (
        <p
          role="status"
          className={`mt-2 text-sm ${message.isError ? 'text-red-600' : 'text-emerald-700'}`}
        >
          {message.text}
        </p>
      ) : (
        <p className="hint">
          Pick the right book from the matches and its cover, author and synopsis are filled in. Add
          the author’s name to narrow it down.
        </p>
      )}
    </div>
  )
}
