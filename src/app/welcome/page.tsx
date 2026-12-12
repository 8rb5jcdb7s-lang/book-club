import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import AvatarUploader from '@/components/AvatarUploader'
import Steps, { JOIN_STEPS } from '@/components/Steps'
import { EssentialsForm, FinishForm } from '@/components/WelcomeForms'

export const metadata: Metadata = { title: 'Welcome' }

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string }>
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/join')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  const displayName = profile?.display_name ?? user.email?.split('@')[0] ?? 'Member'

  // The password is the one thing that can't be skipped: until it's chosen,
  // the page stays on its first part.
  const { step } = await searchParams
  const essentialsDone = user.user_metadata?.password_set === true
  const part = essentialsDone && step !== '1' ? 2 : 1

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        <p className="eyebrow">Welcome to the Book Club</p>
        <h1 className="page-title mt-1">Set up your profile</h1>
        <p className="mt-1 text-sm text-stone-500">Signed in as {user.email}</p>
      </div>

      <Steps steps={JOIN_STEPS} current={2} />

      {part === 1 ? (
        <section className="card space-y-5 p-5 sm:p-6">
          <div>
            <p className="eyebrow">Part 1 of 2</p>
            <h2 className="section-title mt-1">The essentials</h2>
            <p className="mt-1 text-sm text-stone-500">
              Both are needed. The password is what you&apos;ll sign in with from now on.
            </p>
          </div>
          <EssentialsForm displayName={displayName} />
        </section>
      ) : (
        <section className="card space-y-5 p-5 sm:p-6">
          <div>
            <p className="eyebrow">Part 2 of 2</p>
            <h2 className="section-title mt-1">The extras</h2>
            <p className="mt-1 text-sm text-stone-500">
              Name and password saved ✓ You&apos;re in. These two are optional.
            </p>
          </div>
          <div>
            <p className="label">
              A picture
              <span className="ml-1.5 text-xs font-bold text-stone-400">Optional</span>
            </p>
            <AvatarUploader userId={user.id} name={displayName} url={profile?.avatar_url ?? null} />
            <p className="hint">Saved as soon as you choose it.</p>
          </div>
          <FinishForm bio={profile?.bio ?? ''} />
        </section>
      )}
    </div>
  )
}
