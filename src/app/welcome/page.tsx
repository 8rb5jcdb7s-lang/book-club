import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'
import { finishWelcome } from '@/lib/actions/profile'
import AvatarUploader from '@/components/AvatarUploader'
import { BioForm, DisplayNameForm, PasswordForm } from '@/components/ProfileForms'

export const metadata: Metadata = { title: 'Welcome' }

export default async function WelcomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  if (!user) redirect('/join')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()
  const displayName = profile?.display_name ?? user.email?.split('@')[0] ?? 'Member'

  const steps = [
    {
      title: 'Choose a password',
      hint: 'So you can sign in without waiting for an email. At least 8 characters.',
      body: <PasswordForm />,
    },
    {
      title: 'Add a picture',
      hint: 'It sits next to your ratings and notes.',
      body: (
        <AvatarUploader userId={user.id} name={displayName} url={profile?.avatar_url ?? null} />
      ),
    },
    {
      title: 'Your name',
      hint: 'What the rest of the club sees.',
      body: <DisplayNameForm displayName={displayName} />,
    },
    {
      title: 'A line about you',
      hint: 'Optional: what you like to read, or anything else.',
      body: <BioForm bio={profile?.bio ?? ''} />,
    },
  ]

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="eyebrow">Welcome to the Book Club</p>
        <h1 className="page-title mt-1">Let&apos;s set you up</h1>
        <p className="mt-1 text-sm text-stone-500">
          Signed in as {user.email}. Each step saves on its own, and all of it can be changed later
          from your profile.
        </p>
      </div>

      <ol className="space-y-4">
        {steps.map((step, index) => (
          <li key={step.title} className="card space-y-4 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-sun font-serif font-semibold text-ink"
              >
                {index + 1}
              </span>
              <div>
                <h2 className="section-title">{step.title}</h2>
                <p className="text-sm text-stone-500">{step.hint}</p>
              </div>
            </div>
            {step.body}
          </li>
        ))}
      </ol>

      <form action={finishWelcome} className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary">
          Done, take me to the club
        </button>
        <p className="hint">You can install the site on your phone&apos;s Home Screen too.</p>
      </form>
    </div>
  )
}
