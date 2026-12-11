import Link from 'next/link'

/**
 * "← History": the way back to the page a detail page belongs to. Always the
 * first thing on the page, in the same spot and style everywhere.
 */
export default function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-block text-sm font-bold text-stone-500 hover:text-ink">
      <span aria-hidden="true">← </span>
      {children}
    </Link>
  )
}
