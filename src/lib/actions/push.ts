'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { createAdminClient } from '@/lib/supabase/admin'
import { pushConfigured, sendPush } from '@/lib/push'
import { isPushKind } from '@/lib/pushKinds'

type Result = { error?: string } | undefined

const MIGRATION_HINT =
  'Notifications need a one-time database update: run supabase/migrations/add_push_notifications.sql in the Supabase SQL editor.'

function friendly(message: string): string {
  return /push_subscriptions|push_muted/.test(message) ? MIGRATION_HINT : message
}

/** Remembers this device so the club's notifications reach it. */
export async function savePushSubscription(sub: {
  endpoint?: string
  keys?: { p256dh?: string; auth?: string }
}): Promise<Result> {
  const endpoint = sub.endpoint ?? ''
  const p256dh = sub.keys?.p256dh ?? ''
  const auth = sub.keys?.auth ?? ''
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2000 || !p256dh || !auth) {
    return { error: 'This device didn’t give a usable notification address.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  // A phone that someone else was signed in on hands over its address.
  const admin = createAdminClient()
  if (admin) await admin.from('push_subscriptions').delete().eq('endpoint', endpoint)

  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ user_id: user.id, endpoint, p256dh, auth }, { onConflict: 'endpoint' })
  if (error) return { error: friendly(error.message) }
  return undefined
}

/** Forgets this device (notifications switched off here). */
export async function removePushSubscription(endpoint: string): Promise<Result> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)
    .eq('user_id', user.id)
  if (error) return { error: friendly(error.message) }
  return undefined
}

/**
 * Forgets every device except this one. Removing the app from the Home
 * Screen and adding it again leaves the old install's sign-up behind; this
 * clears it out.
 */
export async function removeOtherPushSubscriptions(keepEndpoint: string): Promise<Result> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', user.id)
    .neq('endpoint', keepEndpoint)
  if (error) return { error: friendly(error.message) }

  revalidatePath('/profile')
  return undefined
}

/** Saves which kinds of notification the member has switched off. */
export async function setPushMuted(kinds: string[]): Promise<Result> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { error: 'Not signed in.' }

  const { error } = await supabase
    .from('profiles')
    .update({ push_muted: [...new Set(kinds.filter(isPushKind))] })
    .eq('id', user.id)
  if (error) return { error: friendly(error.message) }

  revalidatePath('/profile')
  return undefined
}

export type TestPushResult = { ok: boolean; message: string }

/** Sends a notification to the signed-in member's own devices. */
export async function sendTestPush(): Promise<TestPushResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return { ok: false, message: 'Not signed in.' }

  const admin = createAdminClient()
  if (!pushConfigured() || !admin) {
    return { ok: false, message: 'The site doesn’t have its notification keys yet.' }
  }

  const outcome = await sendPush(admin, [user.id], null, {
    title: 'Book Club notifications are on',
    body: 'This is what a club update looks like. Tap to open the app.',
    url: '/',
    tag: 'test',
  })
  if (outcome.sent > 0) {
    return {
      ok: true,
      message: `Sent to ${outcome.sent} ${outcome.sent === 1 ? 'device' : 'devices'}. It should arrive in a few seconds.`,
    }
  }
  return {
    ok: false,
    message: outcome.error
      ? `Couldn’t send: ${outcome.error}`
      : 'No device is signed up yet. Turn notifications on first.',
  }
}
