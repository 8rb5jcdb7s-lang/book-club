import type { SupabaseClient } from '@supabase/supabase-js'

export type SessionUser = { id: string; email: string | null }

/**
 * Who is signed in, worked out from the session cookie without a round trip
 * to Supabase: the token's signature is checked locally against the
 * project's public keys (which are fetched once and then cached). The
 * database still checks the same token on every query, so this is only ever
 * used to decide what to show and whose rows to ask for.
 *
 * Shaped like `supabase.auth.getUser()` so it drops into the same spots.
 */
export async function getSessionUser(
  supabase: SupabaseClient
): Promise<{ data: { user: SessionUser | null } }> {
  try {
    const { data } = await supabase.auth.getClaims()
    const claims = data?.claims
    if (claims?.sub) {
      return {
        data: {
          user: { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null },
        },
      }
    }
  } catch {
    // Fall through to asking Supabase directly.
  }
  // Couldn't be settled locally (or nobody is signed in): ask Supabase, which
  // is what every request used to do.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { data: { user: user ? { id: user.id, email: user.email ?? null } : null } }
}
