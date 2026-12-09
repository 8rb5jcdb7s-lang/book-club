'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/logout/actions'
import Avatar from '@/components/Avatar'

/** The avatar in the header (wide screens): opens a small menu of account links. */
export default function UserMenu({
  userId,
  name,
  avatarUrl,
}: {
  userId: string
  name: string
  avatarUrl: string | null
}) {
  const root = useRef<HTMLDivElement>(null)
  // Remembering where it was opened means going anywhere closes it.
  const pathname = usePathname()
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const open = openedAt === pathname
  const setOpen = (next: boolean) => setOpenedAt(next ? pathname : null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpenedAt(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenedAt(null)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const item =
    'block w-full rounded-xl px-3 py-2 text-left text-sm font-bold text-stone-700 hover:bg-amber-100 hover:text-ink'

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-200/70"
      >
        <Avatar name={name} url={avatarUrl} size={7} showTooltip={false} />
        <span className="max-w-32 truncate">{name}</span>
        <span aria-hidden="true" className="text-xs text-stone-400">
          ▾
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="confirm-dialog absolute right-0 z-40 mt-2 w-52 rounded-2xl border-2 border-ink bg-white p-1.5 shadow-[0_4px_0_0_var(--color-ink)]"
        >
          <Link role="menuitem" href={`/members/${userId}`} className={item}>
            Your page
          </Link>
          <Link role="menuitem" href="/profile" className={item}>
            Edit profile
          </Link>
          <Link role="menuitem" href="/profile?tab=settings" className={item}>
            Settings
          </Link>
          <hr className="my-1 border-stone-200" />
          <form action={logout}>
            <button type="submit" role="menuitem" className={item}>
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
