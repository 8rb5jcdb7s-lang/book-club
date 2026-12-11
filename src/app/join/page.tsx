import type { Metadata } from 'next'
import Link from 'next/link'
import JoinForm from '@/components/JoinForm'

const description = 'You’ve been invited. Enter your email to set up your profile.'

export const metadata: Metadata = {
  title: 'Join the Book Club',
  description,
  openGraph: { title: 'Join the Book Club', description },
}

export default function JoinPage() {
  return (
    <div className="flex min-h-[calc(100dvh-5rem)] items-center justify-center">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="eyebrow">You&apos;re invited</p>
          <h1 className="mt-1 text-4xl font-semibold text-stone-900">Join the Book Club</h1>
          <p className="mt-2 text-sm text-stone-500">
            Enter your email and we&apos;ll send a link. Open it to choose a password and a picture,
            and you&apos;re in.
          </p>
        </div>
        <div className="card p-6 sm:p-8">
          <JoinForm />
        </div>
        <p className="mt-4 text-center text-xs text-stone-400">
          Already set up?{' '}
          <Link href="/login" className="underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
