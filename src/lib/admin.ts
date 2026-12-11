/**
 * The one member who runs the club: only they can invite people and decide
 * who is in the picking rotation. Set ADMIN_USER_ID to hand this to someone
 * else.
 */
const DEFAULT_ADMIN_ID = '59856208-6994-4f6b-859d-7d9162f44248'

export function isAdmin(userId: string | null | undefined): boolean {
  if (!userId) return false
  return userId === (process.env.ADMIN_USER_ID?.trim() || DEFAULT_ADMIN_ID)
}
