import { NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

// Only allow redirects to paths on this site ("/books"), never to another
// host ("//evil.com", "@evil.com", "https://evil.com").
function safeNextPath(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) {
    return '/'
  }
  return next
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const next = safeNextPath(searchParams.get('next'))

  const supabase = await createClient()

  // A member signing in for the first time is shown round before anything else.
  const isNew = async () => {
    const { data } = await supabase.auth.getUser()
    return data.user?.user_metadata?.needs_welcome === true
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${(await isNew()) ? '/welcome' : next}`)
  } else if (tokenHash && type) {
    // Invite / recovery / magic-link emails that use the token-hash template.
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash })
    if (!error) {
      const destination =
        type === 'invite' || (await isNew())
          ? '/welcome'
          : type === 'recovery'
            ? '/profile?tab=settings'
            : next
      return NextResponse.redirect(`${origin}${destination}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`)
}
