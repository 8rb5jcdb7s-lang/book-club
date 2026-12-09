export const REACTIONS = [
  { key: 'like', emoji: '👍', label: 'Like' },
  { key: 'love', emoji: '❤️', label: 'Love' },
  { key: 'laugh', emoji: '😂', label: 'Funny' },
  { key: 'fire', emoji: '🔥', label: 'Fire' },
  { key: 'hmm', emoji: '🤔', label: 'Hmm' },
] as const

export type ReactionKey = (typeof REACTIONS)[number]['key']

export function isReactionKey(value: string): value is ReactionKey {
  return REACTIONS.some((r) => r.key === value)
}

/** One row of the reactions table: on a note or on a quote, never both. */
export type ReactionRow = {
  note_id: string | null
  quote_id: string | null
  user_id: string
  emoji: string
}

export type ReactionSummary = {
  key: ReactionKey
  count: number
  /** Whether the person looking has given this one. */
  mine: boolean
  names: string[]
}

/** Which note or quote a reaction is on. */
export type ReactionTarget = { noteId: string } | { quoteId: string }

/**
 * Groups reactions by the note (or quote) they're on. Each entry lists only
 * the emoji someone has actually used, in the order of REACTIONS.
 */
export function summarizeReactions(
  rows: ReactionRow[],
  field: 'note_id' | 'quote_id',
  viewerId: string | null,
  names: Map<string, string>
): Record<string, ReactionSummary[]> {
  const result: Record<string, ReactionSummary[]> = {}
  for (const { key } of REACTIONS) {
    for (const row of rows) {
      const id = row[field]
      if (!id || row.emoji !== key) continue
      const list = (result[id] ??= [])
      let summary = list.find((s) => s.key === key)
      if (!summary) list.push((summary = { key, count: 0, mine: false, names: [] }))
      summary.count += 1
      summary.names.push(names.get(row.user_id) ?? 'Someone')
      if (row.user_id === viewerId) summary.mine = true
    }
  }
  return result
}

/** Total reactions on each note or quote. */
export function reactionCounts(rows: ReactionRow[], field: 'note_id' | 'quote_id'): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const id = row[field]
    if (id && isReactionKey(row.emoji)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}
