'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { isReactionKey, type ReactionTarget } from '@/lib/reactions'

/** Adds or removes one of the signed-in member's reactions on a note or quote. */
export async function setReaction(
  target: ReactionTarget,
  emoji: string,
  on: boolean
): Promise<{ error?: string } | undefined> {
  if (!isReactionKey(emoji)) return { error: 'Unknown reaction.' }
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Not signed in.' }

  const column = 'noteId' in target ? 'note_id' : 'quote_id'
  const id = 'noteId' in target ? target.noteId : target.quoteId

  const { error } = on
    ? await supabase.from('reactions').insert({ user_id: user.id, [column]: id, emoji })
    : await supabase.from('reactions').delete().eq('user_id', user.id).eq(column, id).eq('emoji', emoji)

  // Reacting twice with the same emoji is already what was asked for.
  if (error && error.code !== '23505') return { error: error.message }

  revalidatePath('/', 'layout')
  return undefined
}
