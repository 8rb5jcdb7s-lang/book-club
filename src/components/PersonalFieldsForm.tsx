import type { PersonalBookFields } from '@/lib/personals'

/**
 * The fields a member fills in about a personal book: finished or reading,
 * stars, the date and a note. The same form wherever a personal book is edited.
 */
export default function PersonalFieldsForm({
  fields,
  onChange,
  today,
  idPrefix = 'personal',
}: {
  fields: PersonalBookFields
  onChange: <K extends keyof PersonalBookFields>(key: K, value: PersonalBookFields[K]) => void
  today: string
  idPrefix?: string
}) {
  return (
    <>
      <div className="flex gap-2">
        {(['read', 'reading'] as const).map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={fields.status === status}
            onClick={() => onChange('status', status)}
            className={`btn btn-sm ${fields.status === status ? 'bg-sun' : 'btn-secondary'}`}
          >
            {status === 'read' ? 'Finished it' : 'Reading now'}
          </button>
        ))}
      </div>

      <div>
        <p className="label">Your rating</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex items-center" role="group" aria-label="Rating in half stars">
            {[1, 2, 3, 4, 5].map((n) => {
              const fill =
                fields.rating === null ? 0 : Math.max(0, Math.min(1, fields.rating - n + 1))
              return (
                <span key={n} className="relative px-0.5 text-4xl leading-none text-stone-300">
                  ★
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0.5 overflow-hidden text-amber-500"
                    style={{ width: `calc((100% - 0.25rem) * ${fill})` }}
                  >
                    ★
                  </span>
                  {/* Left half of the star is the half, right half the whole. */}
                  {[n - 0.5, n].map((score) => (
                    <button
                      key={score}
                      type="button"
                      aria-label={`${score} ${score === 1 ? 'star' : 'stars'}`}
                      aria-pressed={fields.rating === score}
                      // Tapping the current rating again clears it.
                      onClick={() => onChange('rating', fields.rating === score ? null : score)}
                      className={`absolute inset-y-0 w-1/2 ${score === n ? 'right-0' : 'left-0'}`}
                    />
                  ))}
                </span>
              )
            })}
          </div>
          <span className="text-xs text-stone-500">
            {fields.rating === null ? 'Not rated' : `${fields.rating} of 5`}
          </span>
          {fields.rating !== null && (
            <button
              type="button"
              onClick={() => onChange('rating', null)}
              className="text-xs font-bold text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
        <p className="hint">Tap the left side of a star for a half.</p>
      </div>

      {fields.status === 'read' && (
        <div>
          <label htmlFor={`${idPrefix}-finished`} className="label">
            Finished on
          </label>
          <input
            id={`${idPrefix}-finished`}
            type="date"
            max={today}
            value={fields.date_finished ?? ''}
            onChange={(e) => onChange('date_finished', e.target.value || null)}
            className="input"
          />
        </div>
      )}

      <div>
        <label htmlFor={`${idPrefix}-note`} className="label">
          What you thought <span className="font-normal text-stone-400">(optional)</span>
        </label>
        <textarea
          id={`${idPrefix}-note`}
          rows={3}
          maxLength={2000}
          value={fields.note ?? ''}
          onChange={(e) => onChange('note', e.target.value || null)}
          className="input"
        />
      </div>
    </>
  )
}
