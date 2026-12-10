'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import PersonalFieldsForm from '@/components/PersonalFieldsForm'
import { deletePersonalBook, savePersonalBook } from '@/lib/actions/personals'
import { confirmDialog } from '@/lib/confirm'
import type { PersonalBook, PersonalBookFields } from '@/lib/personals'
import { toast } from '@/lib/toast'

/**
 * On a personal book's own page, for its owner: change the rating, date and
 * note, or remove the book. The same form as the Edit dialog on the profile.
 */
export default function PersonalEditor({ book, today }: { book: PersonalBook; today: string }) {
  const router = useRouter()
  const [fields, setFields] = useState<PersonalBookFields | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function open() {
    setError(null)
    setFields({
      status: book.status,
      rating: book.rating,
      date_finished: book.date_finished,
      note: book.note,
    })
  }

  function save() {
    if (!fields) return
    setError(null)
    startTransition(async () => {
      const result = await savePersonalBook(book.id, fields)
      if (result?.error) {
        setError(result.error)
        return
      }
      toast('Saved')
      setFields(null)
      router.refresh()
    })
  }

  async function remove() {
    const yes = await confirmDialog(`Remove “${book.title}” from your Personals?`, {
      confirmLabel: 'Remove',
      danger: true,
    })
    if (!yes) return
    startTransition(async () => {
      const result = await deletePersonalBook(book.id)
      if (result?.error) {
        toast(result.error, 'error')
        return
      }
      toast(`Removed “${book.title}”`)
      router.push(`/members/${book.user_id}#personals`)
    })
  }

  if (!fields) {
    return (
      <button type="button" onClick={open} className="btn btn-secondary btn-sm">
        {book.rating === null && !book.note ? 'Rate it or add a note' : 'Edit rating and note'}
      </button>
    )
  }

  return (
    <form
      className="card space-y-4 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <PersonalFieldsForm
        fields={fields}
        onChange={(key, value) => setFields((f) => (f ? { ...f, [key]: value } : f))}
        today={today}
        idPrefix="page-personal"
      />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={remove}
          disabled={isPending}
          className="btn btn-ghost btn-sm hover:text-red-700"
        >
          Remove
        </button>
        <button
          type="button"
          onClick={() => setFields(null)}
          disabled={isPending}
          className="btn btn-secondary ml-auto"
        >
          Cancel
        </button>
        <button type="submit" disabled={isPending} className="btn btn-primary">
          {isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}
