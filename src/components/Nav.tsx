import { clubStart, wasMemberFor } from '@/lib/membership'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import NavLinks from '@/components/NavLinks'
import TabBar from '@/components/TabBar'
import UserMenu from '@/components/UserMenu'
import AppBadge from '@/components/AppBadge'

export default async function Nav() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)

  if (!user) return null

  const [{ data: profiles }, { data: books }, { data: mine }] = await Promise.all([
    supabase.from('profiles').select('id, display_name, avatar_url, created_at'),
    supabase.from('books').select('id, status, date_finished'),
    supabase.from('ratings_notes').select('*').eq('user_id', user.id),
  ])
  // Finished books this member hasn't scored or marked "did not finish":
  // the number on the home-screen icon.
  const settled = new Set(
    (mine ?? []).filter((r) => r.rating !== null || r.did_not_finish).map((r) => r.book_id)
  )
  const profile = (profiles ?? []).find((p) => p.id === user.id)
  const start = clubStart(profiles ?? [])
  // Books from before a newer member joined aren't theirs to rate.
  const unrated = (books ?? []).filter(
    (b) =>
      b.status === 'finished' &&
      !settled.has(b.id) &&
      wasMemberFor(profile?.created_at, start, b.date_finished)
  ).length
  // Books the club hasn't read yet light up their own tab, not History.
  const bookTabs: Record<string, string> = {}
  for (const b of books ?? []) {
    if (b.status === 'queued') bookTabs[b.id] = '/want-to-read'
    else if (b.status === 'reading') bookTabs[b.id] = '/'
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
              <rect
                x="1"
                y="1"
                width="30"
                height="30"
                rx="6"
                fill="#fbf6ec"
                stroke="#2b2520"
                strokeWidth="2"
              />
              <rect
                x="7"
                y="19.500"
                width="18"
                height="5"
                rx="1.500"
                fill="#fcd34d"
                stroke="#2b2520"
                strokeWidth="1.800"
              />
              <rect
                x="9"
                y="13.700"
                width="15"
                height="5"
                rx="1.500"
                fill="#7dd3fc"
                stroke="#2b2520"
                strokeWidth="1.800"
              />
              <rect
                x="8"
                y="7.900"
                width="16"
                height="5"
                rx="1.500"
                fill="#fda4af"
                stroke="#2b2520"
                strokeWidth="1.800"
              />
            </svg>
            <span className="font-serif text-xl font-semibold text-stone-900">Book Club</span>
          </Link>

          <NavLinks bookTabs={bookTabs} />

          <div className="hidden items-center gap-2 sm:ml-auto sm:flex">
            <UserMenu
              userId={user.id}
              name={profile?.display_name ?? user.email ?? 'Profile'}
              avatarUrl={profile?.avatar_url ?? null}
            />
          </div>
        </div>
      </header>
      <AppBadge count={unrated} />
      <TabBar
        bookTabs={bookTabs}
        userId={user.id}
        name={profile?.display_name ?? user.email ?? '?'}
        avatarUrl={profile?.avatar_url ?? null}
      />
    </>
  )
}
