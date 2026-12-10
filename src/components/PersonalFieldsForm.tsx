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
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
              aria-pressed={fields.rating === n}
              // Tapping the current rating again clears it.
              onClick={() => onChange('rating', fields.rating === n ? null : n)}
              className={`text-3xl leading-none transition-transform hover:scale-110 ${
                fields.rating !== null && n <= fields.rating ? 'text-amber-500' : 'text-stone-300'
              }`}
            >
              ★
            </button>
          ))}
          <span className="ml-2 text-xs text-stone-500">
            {fields.rating === null ? 'Not rated' : `${fields.rating} of 5`}
          </span>
        </div>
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
