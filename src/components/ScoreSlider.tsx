'use client'

import { useRef } from 'react'

const MIN = 1
const MAX = 10
const STEP = 0.5
// Half the thumb's width, so the ends of the scale sit inside the track.
const INSET = 18

function clamp(value: number): number {
  return Math.min(MAX, Math.max(MIN, Math.round(value / STEP) * STEP))
}

function hue(value: number): number {
  return ((value - MIN) / (MAX - MIN)) * 120 // red to green, as on the score badges
}

/**
 * Picks a score from 1 to 10 in half points: drag along the track, tap
 * anywhere on it, tap a number, or nudge with the − and + buttons.
 */
export default function ScoreSlider({
  value,
  onChange,
}: {
  value: number | null
  onChange: (value: number | null) => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  function valueAt(clientX: number): number {
    const rect = track.current!.getBoundingClientRect()
    const ratio = (clientX - rect.left - INSET) / (rect.width - INSET * 2)
    return clamp(MIN + ratio * (MAX - MIN))
  }

  function set(next: number) {
    if (next !== value) onChange(next)
  }

  const position = value === null ? 0 : (value - MIN) / (MAX - MIN)
  const thumbLeft = `calc(${INSET}px + ${position} * (100% - ${INSET * 2}px))`

  return (
    <div>
      <div className="flex items-center gap-3">
        <span
          key={value ?? 'none'}
          className={`inline-flex h-14 min-w-18 items-center justify-center rounded-2xl border-2 px-3 font-serif text-3xl font-semibold tabular-nums ${
            value === null ? 'border-dashed border-stone-300 text-stone-300' : 'score-bump border-ink text-ink'
          }`}
          style={value === null ? undefined : { backgroundColor: `hsl(${hue(value)}, 80%, 80%)` }}
          aria-hidden
        >
          {value === null ? '–' : value}
        </span>
        <p className="min-w-0 flex-1 text-sm text-stone-500">
          {value === null ? 'Drag the bar or tap a number to score it.' : 'out of 10'}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => set(clamp((value ?? MIN + STEP) - STEP))}
            disabled={value === MIN}
            aria-label="Half a point lower"
            className="btn btn-secondary btn-sm size-9 justify-center p-0 text-lg"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => set(clamp((value ?? MIN - STEP) + STEP))}
            disabled={value === MAX}
            aria-label="Half a point higher"
            className="btn btn-secondary btn-sm size-9 justify-center p-0 text-lg"
          >
            +
          </button>
        </div>
      </div>

      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Your rating out of 10"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? 'No rating yet' : `${value} out of 10`}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          set(valueAt(e.clientX))
        }}
        onPointerMove={(e) => {
          if (dragging.current) set(valueAt(e.clientX))
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onKeyDown={(e) => {
          const moves: Record<string, number> = {
            ArrowRight: STEP,
            ArrowUp: STEP,
            ArrowLeft: -STEP,
            ArrowDown: -STEP,
            PageUp: 1,
            PageDown: -1,
          }
          if (e.key in moves) set(clamp((value ?? 5) + moves[e.key]))
          else if (e.key === 'Home') set(MIN)
          else if (e.key === 'End') set(MAX)
          else return
          e.preventDefault()
        }}
        // Sideways drags are ours; up-and-down still scrolls the page.
        className="relative mt-3 h-11 cursor-pointer touch-pan-y rounded-full select-none"
      >
        <div className="absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-full border-2 border-ink bg-white">
          {value !== null && (
            <div
              className="h-full transition-[width,background-color] duration-100"
              style={{ width: thumbLeft, backgroundColor: `hsl(${hue(value)}, 80%, 72%)` }}
            />
          )}
        </div>
        {value !== null && (
          <span
            className="absolute top-1/2 size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-white shadow-[0_3px_0_0_var(--color-ink)] transition-[left] duration-100"
            style={{ left: thumbLeft }}
          />
        )}
      </div>

      <div className="relative mt-0.5 h-7" style={{ marginInline: INSET }}>
        {Array.from({ length: MAX - MIN + 1 }, (_, i) => i + MIN).map((n) => (
          <button
            key={n}
            type="button"
            tabIndex={-1}
            onClick={() => set(n)}
            aria-label={`${n} out of 10`}
            className={`absolute top-0 h-7 w-7 -translate-x-1/2 rounded-full text-sm font-extrabold tabular-nums transition-colors ${
              value !== null && Math.abs(value - n) < 0.01 ? 'text-ink' : 'text-stone-400 hover:text-ink'
            }`}
            style={{ left: `${((n - MIN) / (MAX - MIN)) * 100}%` }}
          >
            {n}
          </button>
        ))}
      </div>

      {value !== null && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="mt-1 text-sm font-bold text-stone-400 hover:text-ink"
        >
          Clear score
        </button>
      )}
    </div>
  )
}
