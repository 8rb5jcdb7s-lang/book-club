/** The reactions offered first; any other emoji can be picked or typed. */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🔥', '🤔']

export const MORE_REACTIONS = [
  '😍', '🥹', '😭', '😮', '🤯', '😬', '🙄', '😴',
  '👏', '🙌', '🙏', '💯', '🎉', '✨', '👀', '🧠',
  '📚', '💀', '🤡', '🥱', '😤', '🤝', '🫡', '👎',
  '🥰', '😎', '😅', '🥲', '🫠', '😱', '😡', '🤮',
  '🤓', '🧐', '🥳', '🫶', '💔', '💪', '👌', '🤷',
  '📖', '🤌', '😇',
]

// Reactions saved before any emoji was allowed were stored by name.
const LEGACY: Record<string, string> = { like: '👍', love: '❤️', laugh: '😂', fire: '🔥', hmm: '🤔' }

/** The names an emoji may have been saved under, for finding rows to remove. */
export function storedForms(emoji: string): string[] {
  return [emoji, ...Object.keys(LEGACY).filter((name) => LEGACY[name] === emoji)]
}

/**
 * The single emoji in some typed text (the first, if there are several), or
 * null if there isn't one.
 */
export function singleEmoji(text: string): string | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 32) return null
  const graphemes =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(trimmed)].map((s) => s.segment)
      : [trimmed]
  return graphemes.find((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) ?? null
}

/** One row of the reactions table: on a note or on a quote, never both. */
export type ReactionRow = {
  note_id: string | null
  quote_id: string | null
  user_id: string
  emoji: string
}

export type ReactionSummary = {
  emoji: string
  count: number
  /** Whether the person looking has given this one. */
  mine: boolean
  names: string[]
}

/** Which note or quote a reaction or reply is on. */
export type ReactionTarget = { noteId: string } | { quoteId: string }

function shown(row: ReactionRow): string | null {
  return LEGACY[row.emoji] ?? singleEmoji(row.emoji)
}

/** Quick reactions first, in their usual order; everything else after. */
export function sortReactions(list: ReactionSummary[]): ReactionSummary[] {
  const rank = (emoji: string) => {
    const i = QUICK_REACTIONS.indexOf(emoji)
    return i === -1 ? QUICK_REACTIONS.length : i
  }
  return [...list].sort((a, b) => rank(a.emoji) - rank(b.emoji))
}

/** Groups reactions by the note (or quote) they're on. */
export function summarizeReactions(
  rows: ReactionRow[],
  field: 'note_id' | 'quote_id',
  viewerId: string | null,
  names: Map<string, string>
): Record<string, ReactionSummary[]> {
  const result: Record<string, ReactionSummary[]> = {}
  for (const row of rows) {
    const id = row[field]
    const emoji = shown(row)
    if (!id || !emoji) continue
    const list = (result[id] ??= [])
    let summary = list.find((s) => s.emoji === emoji)
    if (!summary) list.push((summary = { emoji, count: 0, mine: false, names: [] }))
    summary.count += 1
    summary.names.push(names.get(row.user_id) ?? 'Someone')
    if (row.user_id === viewerId) summary.mine = true
  }
  for (const id of Object.keys(result)) result[id] = sortReactions(result[id])
  return result
}

/** Total reactions on each note or quote. */
export function reactionCounts(rows: ReactionRow[], field: 'note_id' | 'quote_id'): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const id = row[field]
    if (id && shown(row)) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

/** A reply under a note or quote, ready to show. */
export type Reply = {
  id: string
  userId: string
  name: string
  avatarUrl: string | null
  body: string
  createdAt: string
}

export type CommentRow = {
  id: string
  note_id: string | null
  quote_id: string | null
  user_id: string
  body: string
  created_at: string
}

/** Groups replies by the note (or quote) they're under, oldest first. */
export function groupReplies(
  rows: CommentRow[],
  field: 'note_id' | 'quote_id',
  people: Map<string, { display_name: string; avatar_url?: string | null }>
): Record<string, Reply[]> {
  const result: Record<string, Reply[]> = {}
  for (const row of [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const id = row[field]
    if (!id) continue
    const person = people.get(row.user_id)
    ;(result[id] ??= []).push({
      id: row.id,
      userId: row.user_id,
      name: person?.display_name ?? 'Someone',
      avatarUrl: person?.avatar_url ?? null,
      body: row.body,
      createdAt: row.created_at,
    })
  }
  return result
}
