// Who a finished book "counts for": someone who joined later isn't asked to
// rate books the club read before their time.

const DAY_MS = 24 * 60 * 60 * 1000
// Everyone who signed up in the site's first weeks was there from the start
// (the earlier books were added to the site after the fact).
const FOUNDING_WINDOW_DAYS = 30

type Joined = { created_at?: string | null }

/** When the first member signed up, or null if that isn't known. */
export function clubStart(profiles: Joined[]): string | null {
  const dates = profiles.map((p) => p.created_at).filter((d): d is string => Boolean(d))
  return dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : null
}

/**
 * Whether a member was around for a book finished on `dateFinished`.
 * Unknown dates give the benefit of the doubt.
 */
export function wasMemberFor(
  joinedAt: string | null | undefined,
  start: string | null,
  dateFinished: string | null | undefined
): boolean {
  if (!joinedAt || !start || !dateFinished) return true
  const founding =
    new Date(joinedAt).getTime() - new Date(start).getTime() <= FOUNDING_WINDOW_DAYS * DAY_MS
  return founding || dateFinished >= joinedAt.slice(0, 10)
}
