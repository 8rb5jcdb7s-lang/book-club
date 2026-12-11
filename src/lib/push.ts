import webpush from 'web-push'
import type { createAdminClient } from '@/lib/supabase/admin'
import { mutedKinds, type PushKind, type PushPayload } from '@/lib/pushKinds'

type Admin = NonNullable<ReturnType<typeof createAdminClient>>

const FALLBACK_SUBJECT = 'https://book-club-sage.vercel.app'

/** The public half of the site's push keys, handed to browsers that subscribe. */
export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY?.trim() || null
}

export function pushConfigured(): boolean {
  return Boolean(pushPublicKey() && process.env.VAPID_PRIVATE_KEY?.trim())
}

// Push services want to know who is sending. Apple rejects localhost here.
function subject(): string {
  const configured = process.env.VAPID_SUBJECT?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim()
  return configured &&
    /^(https:\/\/|mailto:)/.test(configured) &&
    !/localhost|127\.0\.0\.1/.test(configured)
    ? configured
    : FALLBACK_SUBJECT
}

export type PushOutcome = { sent: number; failed: number; error: string | null }

/**
 * Sends a notification to every device the given members have switched on,
 * skipping anyone who has muted this kind. Never throws: push is a nicety, and
 * a failure must not break whatever triggered it. Does nothing until the keys
 * and the table exist.
 */
export async function sendPush(
  admin: Admin,
  userIds: string[],
  kind: PushKind | null,
  build: PushPayload | ((userId: string) => PushPayload)
): Promise<PushOutcome> {
  const outcome: PushOutcome = { sent: 0, failed: 0, error: null }
  if (!pushConfigured() || userIds.length === 0) return outcome

  try {
    const [{ data: subs, error }, { data: profiles }] = await Promise.all([
      admin.from('push_subscriptions').select('*').in('user_id', userIds),
      // '*' so this still works before the push_muted column exists.
      admin.from('profiles').select('*').in('id', userIds),
    ])
    if (error || !subs || subs.length === 0) return outcome

    // Muted for this kind of news, or removed from the club by the admin.
    const muted = new Set(
      (profiles ?? [])
        .filter(
          (p) => p.hidden === true || (kind !== null && mutedKinds(p.push_muted).includes(kind))
        )
        .map((p) => p.id as string)
    )
    const options = {
      vapidDetails: {
        subject: subject(),
        publicKey: pushPublicKey()!,
        privateKey: process.env.VAPID_PRIVATE_KEY!.trim(),
      },
      TTL: 60 * 60 * 24,
    }

    const gone: string[] = []
    await Promise.all(
      subs
        .filter((s) => !muted.has(s.user_id as string))
        .map(async (s) => {
          const payload = typeof build === 'function' ? build(s.user_id as string) : build
          try {
            await webpush.sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              JSON.stringify(payload),
              options
            )
            outcome.sent += 1
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode
            // The device unsubscribed or the app was removed: forget it.
            if (status === 404 || status === 410) gone.push(s.id as string)
            outcome.failed += 1
            outcome.error = e instanceof Error ? e.message.slice(0, 200) : String(e)
          }
        })
    )
    if (gone.length > 0) await admin.from('push_subscriptions').delete().in('id', gone)
    if (outcome.failed > 0) {
      console.error(
        `[push] ${outcome.failed} of ${outcome.sent + outcome.failed} failed: ${outcome.error}`
      )
    }
  } catch (e) {
    console.error('[push] sending failed', e)
    outcome.error = e instanceof Error ? e.message : String(e)
  }
  return outcome
}
