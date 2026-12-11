'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import PersonalFieldsForm from '@/components/PersonalFieldsForm'
import { savePersonalBook } from '@/lib/actions/personals'
import type { PersonalBook, PersonalBookFields } from '@/lib/personals'
import { toast } from '@/lib/toast'

/**
 * On a personal book's own page, for its owner: the rating and note, edited
 * in place as they are on a club book's page. Everything about the book
 * itself (cover, which book it is, removing it) is behind Edit, under the cover.
 */
export default function PersonalActions({
  book,
  today,
  needsMatch,
}: {
  book: PersonalBook
  today: string
  needsMatch: boolean
}) {
  const router = useRouter()
  const [fields, setFields] = useState<PersonalBookFields | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function openEdit() {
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

  return (
    <div className="space-y-4">
      {needsMatch && (
        <p className="panel bg-amber-50 p-3 text-sm text-stone-700">
          <span className="font-extrabold text-ink">We couldn’t place this one,</span> so its cover
          or details may be missing.{' '}
          <Link
            href={`/personals/${book.id}/edit`}
            className="font-bold text-accent hover:underline"
          >
            Fix match
          </Link>
        </p>
      )}

      {!fields && (
        <button type="button" onClick={openEdit} className="btn btn-secondary">
          {book.rating === null && !book.note ? 'Rate it or add a note' : 'Change rating or note'}
        </button>
      )}

      {fields && (
        <form
          className="panel space-y-4 p-4"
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
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setFields(null)}
              disabled={isPending}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={isPending} className="btn btn-primary">
              {isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
