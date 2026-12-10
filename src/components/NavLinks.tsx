'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { tabFor } from '@/lib/navTab'

const links = [
  { href: '/', label: 'Home' },
  { href: '/books', label: 'History' },
  { href: '/want-to-read', label: 'Want to Read' },
  { href: '/stats', label: 'Stats' },
  { href: '/club', label: 'Club' },
]

export default function NavLinks({ bookTabs }: { bookTabs: Record<string, string> }) {
  const current = tabFor(usePathname(), bookTabs)

  return (
    <nav
      aria-label="Main"
      className="hidden items-center gap-1 sm:flex"
    >
      {links.map((link) => {
        const isActive = link.href === current
        return (
          <Link
            key={link.href}
            href={link.href}
            // Load the whole tab ahead of time so switching is instant.
            prefetch
            aria-current={isActive ? 'page' : undefined}
            className={`rounded-full border-2 px-3 py-1 text-sm font-extrabold whitespace-nowrap transition-colors ${
              isActive
                ? 'border-ink bg-sun text-ink shadow-[0_2px_0_0_var(--color-ink)]'
                : 'border-transparent text-stone-600 hover:bg-stone-200/70 hover:text-ink'
            }`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
