'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { FAVORITE_NOTE_MAX, MAX_FAVORITES, type Favorite } from '@/lib/favorites'

type Result = { error?: string; full?: boolean } | undefined

function friendly(error: { message: string; code?: string }): string {
  // 42P01 / PGRST205: the table hasn't been created yet.
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return 'Favorites aren’t switched on yet: the favorites table needs adding in Supabase first.'
  }
  if (/five favorites/i.test(error.message)) return FULL
  return 'Couldn’t save that. Try again in a moment.'
}

const FULL = `You already have ${MAX_FAVORITES} favorites. Take one off first.`

async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  return { supabase, user }
}

/** Hearts a book, or takes the heart off. */
export async function toggleFavorite(target: {
  bookId?: string
  personalBookId?: string
}): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const column = target.bookId ? 'book_id' : 'personal_book_id'
  const bookId = target.bookId ?? target.personalBookId
  if (!bookId) return { error: 'Pick a book.' }

  const { data, error } = await supabase.from('favorites').select('*').eq('user_id', user.id)
  if (error) return { error: friendly(error) }
  const mine = (data as Favorite[] | null) ?? []
  const existing = mine.find((f) => f[column] === bookId)

  if (existing) {
    const { error: gone } = await supabase.from('favorites').delete().eq('id', existing.id)
    if (gone) return { error: friendly(gone) }
  } else {
    if (mine.length >= MAX_FAVORITES) return { error: FULL, full: true }
    if (target.personalBookId) {
      // Only a book from your own Personals.
      const { data: own } = await supabase
        .from('personal_books')
        .select('id')
        .eq('id', bookId)
        .eq('user_id', user.id)
        .maybeSingle()
      if (!own) return { error: 'That book isn’t in your Personals.' }
    }
    const { error: added } = await supabase.from('favorites').insert({
      user_id: user.id,
      [column]: bookId,
      position: Math.max(-1, ...mine.map((f) => f.position)) + 1,
    })
    if (added) return { error: friendly(added) }
  }

  revalidatePath('/', 'layout')
  return undefined
}

/** Why they loved it. */
export async function saveFavoriteNote(id: string, note: string): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase
    .from('favorites')
    .update({ note: note.trim().slice(0, FAVORITE_NOTE_MAX) || null })
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) return { error: friendly(error) }
  revalidatePath('/', 'layout')
  return undefined
}

/** Moves a favourite one place earlier (-1) or later (1). */
export async function moveFavorite(id: string, by: -1 | 1): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const { data, error } = await supabase.from('favorites').select('*').eq('user_id', user.id)
  if (error) return { error: friendly(error) }
  const order = ((data as Favorite[] | null) ?? []).sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)
  )
  const from = order.findIndex((f) => f.id === id)
  const to = from + by
  if (from < 0 || to < 0 || to >= order.length) return undefined
  ;[order[from], order[to]] = [order[to], order[from]]

  for (const [position, favorite] of order.entries()) {
    if (favorite.position === position) continue
    const { error: moved } = await supabase
      .from('favorites')
      .update({ position })
      .eq('id', favorite.id)
      .eq('user_id', user.id)
    if (moved) return { error: friendly(moved) }
  }
  revalidatePath('/', 'layout')
  return undefined
}
