import BackLink from '@/components/BackLink'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PersonalBookEditor from '@/components/PersonalBookEditor'
import type { PersonalBook } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'

export const metadata: Metadata = { title: 'Edit book' }

export default async function EditPersonalBookPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const [
    { data: book },
    {
      data: { user },
    },
  ] = await Promise.all([
    supabase.from('personal_books').select('*').eq('id', id).maybeSingle(),
    getSessionUser(supabase),
  ])
  // Only its owner edits a personal book.
  if (!book || book.user_id !== user?.id) notFound()

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <BackLink href={`/personals/${book.id}`}>Back to book</BackLink>
        <h1 className="page-title mt-1">Edit book</h1>
      </div>
      <PersonalBookEditor book={book as PersonalBook} />
    </div>
  )
}
