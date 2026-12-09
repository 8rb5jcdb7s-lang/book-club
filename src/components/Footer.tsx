import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'

/** A quiet sign-off under every page on wide screens (phones have the tab bar). */
export default async function Footer() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) return null

  const [{ count: members }, { count: finished }] = await Promise.all([
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('books').select('id', { count: 'exact', head: true }).eq('status', 'finished'),
  ])

  return (
    <footer className="mt-auto hidden border-t-2 border-ink/10 sm:block">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-5 text-sm text-stone-500">
        <p>
          <span className="font-serif font-semibold text-ink">Book Club</span>
          {members ? ` · ${members} ${members === 1 ? 'member' : 'members'}` : ''}
          {finished ? ` · ${finished} ${finished === 1 ? 'book' : 'books'} read together` : ''}
        </p>
        <nav aria-label="Footer" className="flex gap-4 font-bold">
          <Link href="/books" className="hover:text-ink">
            History
          </Link>
          <Link href="/want-to-read" className="hover:text-ink">
            Want to Read
          </Link>
          <Link href="/stats" className="hover:text-ink">
            Stats
          </Link>
          <Link href="/profile?tab=settings" className="hover:text-ink">
            Settings
          </Link>
        </nav>
      </div>
    </footer>
  )
}
