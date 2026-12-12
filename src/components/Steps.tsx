/** A numbered strip that says where you are in a short process. */
export default function Steps({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-start gap-2" aria-label="Steps">
      {steps.map((label, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'todo'
        return (
          <li
            key={label}
            aria-current={state === 'current' ? 'step' : undefined}
            className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border-2 font-serif text-sm font-semibold ${
                state === 'current'
                  ? 'border-ink bg-sun text-ink'
                  : state === 'done'
                    ? 'border-ink bg-ink text-white'
                    : 'border-stone-300 bg-white text-stone-400'
              }`}
            >
              {state === 'done' ? '✓' : index + 1}
            </span>
            <span
              className={`text-xs leading-tight ${
                state === 'current'
                  ? 'font-extrabold text-ink'
                  : state === 'done'
                    ? 'font-bold text-stone-600'
                    : 'text-stone-400'
              }`}
            >
              {label}
              {state === 'done' && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export const JOIN_STEPS = ['Enter your email', 'Open the link we email you', 'Set up your profile']
