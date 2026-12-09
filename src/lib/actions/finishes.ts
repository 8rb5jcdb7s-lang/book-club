'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { notifyFinished } from '@/lib/notifications'
import { getSiteUrl } from '@/lib/siteUrl'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { timestampOn, todayStr } from '@/lib/dates'

export async function markFinished(bookId: string) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return

  const { error } = await supabase
    .from('book_finishes')
    .upsert({ book_id: bookId, user_id: user.id }, { onConflict: 'book_id,user_id' })

  if (!error) {
    // Tell everyone else (once per person per book), after the response.
    const siteUrl = await getSiteUrl()
    const finisherId = user.id
    after(() => notifyFinished(bookId, finisherId, siteUrl).catch(console.error))
  }

  revalidatePath('/', 'layout')
}

export async function unmarkFinished(bookId: string) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return

  await supabase
    .from('book_finishes')
    .delete()
    .eq('book_id', bookId)
    .eq('user_id', user.id)

  revalidatePath('/', 'layout')
}

/**
 * Records a finish on a given day, for a book that's already on the shelf:
 * someone who was still reading when the club moved on can log it afterwards.
 * No email goes out for these.
 */
export async function logFinishOn(
  bookId: string,
  date: string
): Promise<{ error?: string } | undefined> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Pick the day you finished.' }
  if (date > todayStr()) return { error: "That day hasn't happened yet." }

  const { data: book } = await supabase
    .from('books')
    .select('date_started')
    .eq('id', bookId)
    .maybeSingle()
  if (book?.date_started && date < book.date_started) {
    return { error: 'That is before the club started the book.' }
  }

  // Today's finishes keep the real time; earlier days get a time on that day.
  const finishedAt = date === todayStr() ? new Date().toISOString() : timestampOn(date)
  const { error } = await supabase
    .from('book_finishes')
    .upsert(
      { book_id: bookId, user_id: user.id, finished_at: finishedAt },
      { onConflict: 'book_id,user_id' }
    )
  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return undefined
}
