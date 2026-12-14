'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Avatar from '@/components/Avatar'
import { tabFor } from '@/lib/navTab'

const ICONS: Record<string, React.ReactNode> = {
  home: <path d="M4 11.5 12 4l8 7.5M6.5 10v9.5h4v-5h3v5h4V10" />,
  history: (
    <>
      <rect x="4" y="4" width="4.5" height="16" rx="1.2" />
      <rect x="9.75" y="7" width="4.5" height="13" rx="1.2" />
      <path d="m16.2 8.3 3.6-1 3 11-3.6 1z" transform="translate(-1.5 0)" />
    </>
  ),
  want: <path d="M6.5 4h11a1 1 0 0 1 1 1v15.500l-6.500-4.300-6.500 4.300V5a1 1 0 0 1 1-1Z" />,
  stats: (
    <>
      <rect x="4" y="12" width="4" height="8" rx="1" />
      <rect x="10" y="5" width="4" height="15" rx="1" />
      <rect x="16" y="9" width="4" height="11" rx="1" />
    </>
  ),
  club: (
    <>
      <circle cx="9" cy="8.500" r="3" />
      <path d="M3.500 19c.4-3 2.700-4.800 5.500-4.800s5.100 1.800 5.500 4.800" />
      <circle cx="17" cy="9.500" r="2.300" />
      <path d="M16.500 14.300c2.200.1 3.700 1.600 4 4.200" />
    </>
  ),
}

const TABS = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/books', label: 'History', icon: 'history' },
  { href: '/want-to-read', label: 'To read', icon: 'want' },
  { href: '/stats', label: 'Stats', icon: 'stats' },
  { href: '/club', label: 'Club', icon: 'club' },
] as const

/**
 * The phone's navigation: a bar of tabs along the bottom edge, where a thumb
 * reaches, like an installed app. Wider screens use the links in the header.
 */
export default function TabBar({
  userId,
  name,
  avatarUrl,
  bookTabs,
}: {
  userId: string
  name: string
  avatarUrl: string | null
  /** Books the club hasn't read yet, and the tab each belongs to. */
  bookTabs: Record<string, string>
}) {
  const pathname = usePathname()
  const current = tabFor(pathname, bookTabs)
  const youActive = pathname.startsWith('/profile') || pathname === `/members/${userId}`
  // Your own page lights up You, not Club.
  const isActive = (href: string) => href === current && !(href === '/club' && youActive)

  const item = (active: boolean) =>
    `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] leading-none font-extrabold transition-colors ${
      active ? 'text-ink' : 'text-stone-500'
    }`
  const pill = (active: boolean) =>
    `flex h-7 w-11 items-center justify-center rounded-full border-2 transition-colors ${
      active ? 'border-ink bg-sun shadow-[0_2px_0_0_var(--color-ink)]' : 'border-transparent'
    }`

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-ink bg-paper/95 backdrop-blur sm:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto flex max-w-md items-stretch px-2 pt-1.5 pb-1">
        {TABS.map((tab) => {
          const active = isActive(tab.href)
          return (
            <Link
              key={tab.href}
              href={tab.href}
              // Load the whole tab ahead of time so switching is instant.
              prefetch
              aria-current={active ? 'page' : undefined}
              className={item(active)}
            >
              <span className={pill(active)}>
                <svg
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {ICONS[tab.icon]}
                </svg>
              </span>
              {tab.label}
            </Link>
          )
        })}
        <Link
          href={`/members/${userId}`}
          aria-current={youActive ? 'page' : undefined}
          className={item(youActive)}
        >
          <span className={pill(youActive)}>
            <Avatar name={name} url={avatarUrl} size={5} showTooltip={false} />
          </span>
          You
        </Link>
      </div>
    </nav>
  )
}
