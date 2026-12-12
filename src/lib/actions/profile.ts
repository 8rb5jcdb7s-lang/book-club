'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { createAdminClient } from '@/lib/supabase/admin'
import { emailConfigured, sendEmail } from '@/lib/email'
import { renderSampleEmail } from '@/lib/notifications'
import { getSiteUrl } from '@/lib/siteUrl'

export type ProfileFormState = { error?: string; saved?: boolean } | undefined

export async function updateDisplayName(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const displayName = String(formData.get('display_name') ?? '').trim()
  if (!displayName) return { error: 'Name cannot be empty.' }
  if (displayName.length > 40) return { error: 'Keep it under 40 characters.' }

  const { error } = await supabase
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', user.id)

  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return { saved: true }
}

export async function updateBio(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const bio = String(formData.get('bio') ?? '').replace(/\s+/g, ' ').trim()
  if (bio.length > 160) return { error: 'Keep it under 160 characters.' }

  const { error } = await supabase
    .from('profiles')
    .update({ bio: bio || null })
    .eq('id', user.id)

  // The bio column is added by a migration.
  if (error && (error.code === 'PGRST204' || error.code === '42703')) {
    return {
      error:
        'Bios need a one-time database update: run supabase/migrations/add_profile_bio.sql in the Supabase SQL editor.',
    }
  }
  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return { saved: true }
}

/** Called after the browser has uploaded the image to the avatars bucket. */
export async function setAvatarUrl(url: string | null): Promise<ProfileFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id)
  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  return { saved: true }
}

export async function changePassword(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient()

  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')

  if (password.length < 8) return { error: 'Use at least 8 characters.' }
  if (password !== confirm) return { error: "The two passwords don't match." }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: error.message }

  return { saved: true }
}

export async function setEmailNotifications(enabled: boolean): Promise<ProfileFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase
    .from('profiles')
    .update({ email_notifications: enabled })
    .eq('id', user.id)

  if (error) {
    // The column is added by supabase/migrations/add_email_notifications.sql.
    if (/email_notifications/.test(error.message)) {
      return { error: 'Email settings aren’t set up yet (a database update is pending).' }
    }
    return { error: error.message }
  }

  revalidatePath('/', 'layout')
  return { saved: true }
}

export type TestEmailResult = { ok: boolean; message: string }

/**
 * Sends a test email to the signed-in member's own address and reports what,
 * if anything, is still missing from the email setup.
 */
export async function sendTestEmail(): Promise<TestEmailResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user?.email) return { ok: false, message: 'Not signed in.' }

  if (!emailConfigured()) {
    return {
      ok: false,
      message:
        'The site has no Gmail login yet: GMAIL_USER and GMAIL_APP_PASSWORD need to be set in Vercel, followed by a redeploy.',
    }
  }

  try {
    const sample = await renderSampleEmail(await getSiteUrl())
    await sendEmail({ to: user.email, subject: 'Book Club test email', ...sample })
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'Unknown error'
    return { ok: false, message: `Gmail refused to send: ${reason.slice(0, 200)}` }
  }

  // The automatic emails also need the secret key and the email log table.
  const admin = createAdminClient()
  if (!admin) {
    return {
      ok: false,
      message: `Test email sent to ${user.email}, but SUPABASE_SECRET_KEY is missing in Vercel, so automatic emails won't go out.`,
    }
  }
  const { error } = await admin.from('email_log').select('id').limit(1)
  if (error) {
    return {
      ok: false,
      message: `Test email sent to ${user.email}, but the email log table isn't there yet (run add_email_notifications.sql), so automatic emails won't go out.`,
    }
  }

  return { ok: true, message: `Sent to ${user.email}. Everything is set up.` }
}

/**
 * The welcome page's first step: the two things a new member has to choose,
 * saved together so there is one button to press.
 */
export async function saveEssentials(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const displayName = String(formData.get('display_name') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const confirm = String(formData.get('confirm') ?? '')
  if (!displayName) return { error: 'Enter your name.' }
  if (displayName.length > 40) return { error: 'Keep your name under 40 characters.' }
  if (password.length < 8) return { error: 'Your password needs at least 8 characters.' }
  if (password !== confirm) return { error: "The two passwords don't match." }

  const { error: nameError } = await supabase
    .from('profiles')
    .update({ display_name: displayName })
    .eq('id', user.id)
  if (nameError) return { error: nameError.message }

  const { error } = await supabase.auth.updateUser({ password, data: { password_set: true } })
  if (error) return { error: error.message }

  revalidatePath('/', 'layout')
  redirect('/welcome?step=2')
}

/**
 * The welcome page's last button: saves the optional line about them, marks
 * the member as shown round, and sends them on.
 */
export async function finishWelcome(formData: FormData): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) redirect('/join')

  const bio = String(formData.get('bio') ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
  // The bio column is added by a migration; without it the bio is skipped.
  if (bio) await supabase.from('profiles').update({ bio }).eq('id', user.id)

  await supabase.auth.updateUser({ data: { needs_welcome: false } })
  revalidatePath('/', 'layout')
  redirect(formData.get('then') === 'goodreads' ? `/members/${user.id}?import=goodreads#personals` : '/')
}
