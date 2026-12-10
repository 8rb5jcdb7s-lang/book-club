/**
 * A section that starts closed: a bar with its title and a one-line summary,
 * which opens to show the rest. No script needed; it's a plain <details>.
 */
export default function Fold({
  title,
  hint,
  children,
}: {
  title: string
  /** A short teaser shown on the closed bar, e.g. "7 rated · average 6.8". */
  hint?: string | null
  children: React.ReactNode
}) {
  return (
    <details className="group/fold">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl border-2 border-ink bg-white px-4 py-3 shadow-[0_3px_0_0_var(--color-ink)] transition-colors hover:bg-amber-50 [&::-webkit-details-marker]:hidden">
        <span className="font-serif text-lg font-semibold text-ink">{title}</span>
        {hint && <span className="ml-auto min-w-0 truncate text-sm text-stone-500">{hint}</span>}
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className={`size-4 shrink-0 text-stone-500 transition-transform group-open/fold:rotate-180 ${hint ? '' : 'ml-auto'}`}
        >
          <path
            d="m5 7.500 5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  )
}
