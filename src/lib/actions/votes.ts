'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'

/** Adds or removes the signed-in member's thumbs-up on a want-to-read book. */
export async function setVote(
  bookId: string,
  voted: boolean
): Promise<{ error?: string; reason?: 'own' } | undefined> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  // A thumbs-up is for the other members: suggesting a book already says you want it.
  if (voted) {
    const { data: book } = await supabase
      .from('books')
      .select('picked_by')
      .eq('id', bookId)
      .maybeSingle()
    if (book?.picked_by === user.id) {
      return { error: 'You can’t upvote your own suggestion.', reason: 'own' }
    }
  }

  const { error } = voted
    ? await supabase
        .from('book_votes')
        .upsert({ book_id: bookId, user_id: user.id }, { onConflict: 'book_id,user_id' })
    : await supabase.from('book_votes').delete().eq('book_id', bookId).eq('user_id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return undefined
}
