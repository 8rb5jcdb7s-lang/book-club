import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { createAdminClient } from '@/lib/supabase/admin'
import { logout } from '@/app/logout/actions'
import { CLUB_TIME_ZONE } from '@/lib/dates'
import AvatarUploader from '@/components/AvatarUploader'
import PushSettings from '@/components/PushSettings'
import { pushPublicKey } from '@/lib/push'
import { mutedKinds } from '@/lib/pushKinds'
import ScoreBadge from '@/components/ScoreBadge'
import MembersAdmin, { type AdminMember } from '@/components/MembersAdmin'
import { isAdmin } from '@/lib/admin'
import {
  BioForm,
  DisplayNameForm,
  EmailToggle,
  PasswordForm,
  TestEmailButton,
} from '@/components/ProfileForms'

export const metadata: Metadata = { title: 'Your profile' }

const EMAIL_KINDS: Record<string, string> = {
  book_started: 'New book',
  finished: 'Someone finished',
  last_to_rate: 'Rating nudge',
  week_left: 'One week to go',
  due_today: 'Finish date',
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const asked = (await searchParams).tab
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) redirect('/login')
  const admins = isAdmin(user.id)
  const tab = asked === 'settings' ? 'settings' : asked === 'admin' && admins ? 'admin' : 'profile'

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  // The email log is only readable with the secret key (members can't query
  // it directly), so it is fetched here on the server.
  type EmailLogRow = {
    id: string
    kind: string
    sent_at: string
    sent_count?: number | null
    failed_count?: number | null
    error?: string | null
    book: { title: string } | null
  }
  let recentEmails: EmailLogRow[] = []
  const admin = createAdminClient()
  if (admin) {
    const { data } = await admin
      .from('email_log')
      .select('*, book:books(title)')
      // Push-only reminders share the log but aren't emails.
      .not('kind', 'like', 'push_%')
      .order('sent_at', { ascending: false })
      .limit(5)
    recentEmails = (data as unknown as EmailLogRow[] | null) ?? []
  }

  // The admin's list of everyone who can sign in.
  let members: AdminMember[] | null = null
  if (tab === 'admin' && admin) {
    const [{ data: accounts }, { data: profiles }] = await Promise.all([
      admin.auth.admin.listUsers({ perPage: 200 }),
      admin.from('profiles').select('*'),
    ])
    const byId = new Map(
      (
        (profiles as
          | { id: string; display_name: string; in_pick_rotation?: boolean; hidden?: boolean }[]
          | null) ?? []
      ).map((p) => [p.id, p])
    )
    members = (accounts?.users ?? [])
      .map((account) => {
        const theirs = byId.get(account.id)
        return {
          id: account.id,
          name: theirs?.display_name ?? account.email?.split('@')[0] ?? 'Member',
          email: account.email ?? '',
          inRotation: theirs?.in_pick_rotation !== false,
          pending: account.user_metadata?.needs_welcome === true,
          hidden: theirs?.hidden === true,
          isAdmin: isAdmin(account.id),
        }
      })
      .sort(
        (a, b) =>
          Number(a.hidden) - Number(b.hidden) ||
          Number(a.pending) - Number(b.pending) ||
          Number(b.inRotation) - Number(a.inRotation) ||
          a.name.localeCompare(b.name)
      )
  }

  // Every book this member has rated, best first; unfinished ones at the end.
  type MyRating = {
    id: string
    rating: number | null
    did_not_finish?: boolean | null
    book: { id: string; title: string; author: string | null } | null
  }
  const { data: ratingRows } = await supabase
    .from('ratings_notes')
    .select('*, book:books(id, title, author)')
    .eq('user_id', user.id)
  const myRatings = ((ratingRows as unknown as MyRating[] | null) ?? []).filter((r) => r.book)
  const ranked = myRatings
    .filter((r) => r.rating !== null)
    .sort(
      (a, b) =>
        (b.rating as number) - (a.rating as number) || a.book!.title.localeCompare(b.book!.title)
    )
  const unfinished = myRatings.filter((r) => r.rating === null && r.did_not_finish)

  // How many devices this member has notifications on for (null until the
  // table exists).
  const { count: deviceCount } = await supabase
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)

  const displayName = profile?.display_name ?? user.email?.split('@')[0] ?? 'Member'

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Your profile</h1>
          <p className="mt-1 text-sm text-stone-500">Signed in as {user.email}</p>
        </div>
        <Link href={`/members/${user.id}`} className="btn btn-secondary">
          See your profile page
        </Link>
      </div>

      <nav aria-label="Profile sections" className="flex gap-2">
        {[
          ['profile', 'Profile', '/profile'],
          ['settings', 'Settings', '/profile?tab=settings'],
          ...(admins ? [['admin', 'Admin', '/profile?tab=admin']] : []),
        ].map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={tab === key ? 'page' : undefined}
            className={`btn btn-sm ${tab === key ? 'bg-sun hover:bg-amber-400' : 'btn-secondary'}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {tab === 'profile' && (
        <>
          <section className="card space-y-6 p-5 sm:p-6">
            <AvatarUploader userId={user.id} name={displayName} url={profile?.avatar_url ?? null} />
            <hr className="border-stone-100" />
            <DisplayNameForm displayName={displayName} />
            <hr className="border-stone-100" />
            <BioForm bio={profile?.bio ?? ''} />
          </section>

          <section className="card p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="section-title">Your ratings</h2>
              {ranked.length > 0 && (
                <p className="text-sm text-stone-500">
                  {ranked.length} rated · average{' '}
                  {(
                    ranked.reduce((sum, r) => sum + (r.rating as number), 0) / ranked.length
                  ).toFixed(1)}
                </p>
              )}
            </div>
            {ranked.length === 0 && unfinished.length === 0 ? (
              <p className="mt-3 text-sm text-stone-500">
                You haven&apos;t rated anything yet. Open a book from History to give it a score.
              </p>
            ) : (
              <ol className="mt-4 space-y-2">
                {ranked.map((r, i) => (
                  <li key={r.id}>
                    <Link
                      href={`/books/${r.book!.id}`}
                      className="group flex items-center gap-3 rounded-2xl border-2 border-ink bg-white px-3 py-2 shadow-[0_3px_0_0_var(--color-ink)] transition-transform hover:-translate-y-0.5"
                    >
                      <span className="w-6 shrink-0 text-center font-serif text-lg font-semibold text-stone-400 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-serif font-semibold text-ink group-hover:underline">
                          {r.book!.title}
                        </span>
                        {r.book!.author && (
                          <span className="block truncate text-xs text-stone-500">
                            {r.book!.author}
                          </span>
                        )}
                      </span>
                      <ScoreBadge rating={r.rating as number} size="sm" decimals={0} />
                    </Link>
                  </li>
                ))}
                {unfinished.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/books/${r.book!.id}`}
                      className="group flex items-center gap-3 rounded-2xl border-2 border-dashed border-stone-300 bg-white px-3 py-2"
                    >
                      <span className="w-6 shrink-0 text-center text-stone-300">–</span>
                      <span className="min-w-0 flex-1 truncate font-serif font-semibold text-stone-600 group-hover:underline">
                        {r.book!.title}
                      </span>
                      <span className="chip bg-stone-200">Did not finish</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      {tab === 'admin' && members && (
        <section className="card space-y-3 p-5 sm:p-6">
          <h2 className="section-title">
            Members <span className="title-count">{members.filter((m) => !m.hidden).length}</span>
          </h2>
          <MembersAdmin members={members} />
        </section>
      )}

      {tab === 'settings' && (
        <>
          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="section-title">Notifications</h2>
            <PushSettings
              publicKey={pushPublicKey()}
              muted={mutedKinds(profile?.push_muted)}
              deviceCount={deviceCount ?? 0}
            />
          </section>

          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="section-title">Emails</h2>
            <EmailToggle enabled={profile?.email_notifications !== false} />
            <TestEmailButton />
            {recentEmails.length > 0 && (
              <div className="panel px-4 py-3">
                <p className="eyebrow">Recent club emails</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {recentEmails.map((email) => {
                    const failed = email.failed_count ?? 0
                    const sent = email.sent_count
                    return (
                      <li
                        key={email.id}
                        className="flex flex-wrap items-baseline justify-between gap-x-3"
                      >
                        <span className="min-w-0">
                          <span className="font-bold text-ink">
                            {EMAIL_KINDS[email.kind] ?? email.kind}
                          </span>
                          {email.book?.title && (
                            <span className="text-stone-600"> · {email.book.title}</span>
                          )}
                          <span className="text-stone-400">
                            {' '}
                            ·{' '}
                            {new Date(email.sent_at).toLocaleString('en-US', {
                              timeZone: CLUB_TIME_ZONE,
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </span>
                        </span>
                        {failed > 0 ? (
                          <span className="font-bold text-red-600">
                            {failed} failed{sent ? `, ${sent} sent` : ''}
                            {email.error ? ` — ${email.error}` : ''}
                          </span>
                        ) : sent != null ? (
                          <span className="font-bold text-emerald-700">Sent to {sent}</span>
                        ) : (
                          <span className="text-stone-400">Sent</span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>

          <section className="card space-y-3 p-5 sm:p-6">
            <h2 className="section-title">Password</h2>
            <PasswordForm />
          </section>

          <form action={logout}>
            <button type="submit" className="btn btn-secondary">
              Sign out
            </button>
          </form>
        </>
      )}
    </div>
  )
}
