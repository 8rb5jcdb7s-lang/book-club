'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type LoginState = { error?: string; message?: string; email?: string } | undefined

function friendlyAuthError(error: { message: string; status?: number; name?: string }): string {
  if (
    error.name === 'AuthRetryableFetchError' ||
    (error.status !== undefined && (error.status === 0 || error.status >= 500)) ||
    /fetch failed|failed to fetch|network/i.test(error.message)
  ) {
    return "Can't reach the database right now. If this keeps happening, the Supabase project may be paused and need restoring from its dashboard."
  }
  if (/invalid login credentials/i.test(error.message)) {
    return 'Wrong email or password.'
  }
  if (/signups? not allowed/i.test(error.message)) {
    return "That email isn't on the invite list."
  }
  return error.message
}

/** Emails a one-time sign-in link; returns what went wrong, if anything. */
async function sendSignInLink(email: string): Promise<string | null> {
  const supabase = await createClient()
  // Use the address the request actually came from, so links in the email
  // point at the deployed site rather than a hard-coded localhost.
  const requestHeaders = await headers()
  const origin =
    requestHeaders.get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      // Invite-only: a sign-in link must never create a new account.
      shouldCreateUser: false,
    },
  })
  return error ? friendlyAuthError(error) : null
}

/**
 * The invitation page: someone who has been given an account proves the email
 * is theirs by opening the link we send, and lands on the welcome page to
 * choose a password and a picture.
 */
export async function join(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim()
  if (!email) return { error: 'Enter your email.' }
  const error = await sendSignInLink(email)
  if (error) return { error, email }
  return {
    message: `Check ${email}: we've sent a link that signs you in and takes you to set up your profile.`,
    email,
  }
}

export async function login(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  const supabase = await createClient()

  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const intent = formData.get('intent')

  if (!email) return { error: 'Enter your email.' }

  if (intent === 'magic-link') {
    const error = await sendSignInLink(email)
    if (error) return { error, email }
    return { message: `Sign-in link sent to ${email}. Check your inbox.`, email }
  }

  if (!password) return { error: 'Enter your password, or use a sign-in link instead.', email }

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { error: friendlyAuthError(error), email }

  redirect('/')
}
