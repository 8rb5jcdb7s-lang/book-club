'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { createAdminClient } from '@/lib/supabase/admin'
import { getSiteUrl } from '@/lib/siteUrl'
import { isAdmin } from '@/lib/admin'

export type InviteState = { error?: string; link?: string; email?: string } | undefined

/** The secret-key client, but only for the club's admin. */
async function adminOnly() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!isAdmin(user?.id)) return null
  return createAdminClient()
}

/**
 * Gives an email address an account (no password: they choose one on the
 * welcome page) and hands back the link to send them. New people start
 * outside the picking rotation.
 */
export async function inviteMember(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter an email address.' }

  const admin = await adminOnly()
  if (!admin) return { error: 'Only the club admin can invite people.' }

  const link = `${await getSiteUrl()}/join`
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { needs_welcome: true },
  })
  if (error) {
    if (/already (been )?registered|already exists/i.test(error.message)) {
      return {
        error: 'That email already has an account. The link still works for them.',
        link,
        email,
      }
    }
    return { error: error.message, email }
  }

  if (data.user) {
    const { error: rotationError } = await admin
      .from('profiles')
      .update({ in_pick_rotation: false })
      .eq('id', data.user.id)
    if (rotationError) {
      return {
        error: `Invited, but couldn't keep them out of the rotation: ${rotationError.message}`,
        link,
        email,
      }
    }
  }

  revalidatePath('/', 'layout')
  return { link, email }
}

export async function setPickRotation(
  memberId: string,
  included: boolean
): Promise<{ error?: string } | undefined> {
  const admin = await adminOnly()
  if (!admin) return { error: 'Only the club admin can change the rotation.' }
  const { error } = await admin
    .from('profiles')
    .update({ in_pick_rotation: included })
    .eq('id', memberId)
  if (error) return { error: error.message }
  revalidatePath('/', 'layout')
}

/**
 * Removes a member without deleting anything: their profile and everything
 * they added stop showing, and they can't sign in. Showing them again brings
 * it all back.
 */
export async function setMemberHidden(
  memberId: string,
  hidden: boolean
): Promise<{ error?: string } | undefined> {
  const admin = await adminOnly()
  if (!admin) return { error: 'Only the club admin can remove people.' }
  if (isAdmin(memberId)) return { error: "You can't remove yourself." }

  const { error } = await admin.from('profiles').update({ hidden }).eq('id', memberId)
  if (error) {
    return {
      error: /hidden/.test(error.message)
        ? 'Run the add_hidden_members migration first.'
        : error.message,
    }
  }
  // Signing in is switched off with it, and back on when they return.
  const { error: banError } = await admin.auth.admin.updateUserById(memberId, {
    ban_duration: hidden ? '876000h' : 'none',
  })
  revalidatePath('/', 'layout')
  if (banError) {
    return { error: `Saved, but their sign-in could not be changed: ${banError.message}` }
  }
}
