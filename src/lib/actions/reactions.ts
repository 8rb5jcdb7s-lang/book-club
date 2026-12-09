'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'
import { notifyReaction, notifyReply } from '@/lib/notifications'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { singleEmoji, storedForms, type ReactionTarget } from '@/lib/reactions'

type Result = { error?: string } | undefined

function where(target: ReactionTarget): { column: 'note_id' | 'quote_id'; id: string } {
  return 'noteId' in target
    ? { column: 'note_id', id: target.noteId }
    : { column: 'quote_id', id: target.quoteId }
}

/** Adds or removes one of the signed-in member's reactions on a note or quote. */
export async function setReaction(target: ReactionTarget, emoji: string, on: boolean): Promise<Result> {
  const clean = singleEmoji(emoji)
  if (!clean || clean !== emoji) return { error: 'That isn’t an emoji.' }
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { column, id } = where(target)

  const { error } = on
    ? await supabase.from('reactions').insert({ user_id: user.id, [column]: id, emoji: clean })
    : await supabase
        .from('reactions')
        .delete()
        .eq('user_id', user.id)
        .eq(column, id)
        .in('emoji', storedForms(clean))

  // Reacting twice with the same emoji is already what was asked for.
  if (error && error.code !== '23505') return { error: error.message }

  if (on && !error) {
    const reactorId = user.id
    after(() => notifyReaction(target, reactorId, clean).catch(console.error))
  }

  revalidatePath('/', 'layout')
  return undefined
}

/** Posts a reply under a note or quote. */
export async function addReply(target: ReactionTarget, body: string): Promise<Result> {
  const text = body.trim()
  if (!text) return { error: 'Write something first.' }
  if (text.length > 1000) return { error: 'Keep replies under 1,000 characters.' }
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { column, id } = where(target)
  const { error } = await supabase.from('comments').insert({ user_id: user.id, [column]: id, body: text })
  if (error) return { error: error.message }

  const replierId = user.id
  after(() => notifyReply(target, replierId, text).catch(console.error))

  revalidatePath('/', 'layout')
  return undefined
}

/** Deletes one of the signed-in member's own replies. */
export async function deleteReply(replyId: string): Promise<Result> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase.from('comments').delete().eq('id', replyId).eq('user_id', user.id)
  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return undefined
}
