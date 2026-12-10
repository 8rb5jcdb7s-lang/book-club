// Finding emojis by word ("heart", "book"). Kept free of imports so it can be
// checked on its own; the keyword list itself is loaded by the picker.

/** Every emoji with the words that describe it, the first being its name. */
export type EmojiKeywords = Record<string, string[]>

/** The emojis that best match what was typed, best first. */
export function searchEmojis(data: EmojiKeywords, query: string, limit = 40): string[] {
  const words = query
    .toLowerCase()
    .split(/[\s_]+/)
    .filter(Boolean)
  if (words.length === 0) return []

  const found: { emoji: string; score: number; order: number }[] = []
  let order = 0
  for (const [emoji, keywords] of Object.entries(data)) {
    order += 1
    // Every typed word has to match something; the best match of each counts.
    let total = 0
    for (const word of words) {
      let best = 0
      keywords.forEach((keyword, i) => {
        const parts = keyword.toLowerCase().split('_')
        const isName = i === 0
        let score = 0
        if (keyword.toLowerCase() === word) score = isName ? 100 : 60
        else if (parts.includes(word)) {
          // "red heart" should beat "smiling face with heart eyes" for "heart".
          score = isName ? 70 + (parts.at(-1) === word ? 8 : 0) - Math.min(parts.length, 8) : 40
        }
        else if (parts.some((p) => p.startsWith(word))) score = isName ? 30 : 20
        else if (word.length >= 3 && keyword.toLowerCase().includes(word)) score = 5
        if (score > best) best = score
      })
      if (best === 0) {
        total = 0
        break
      }
      total += best
    }
    if (total > 0) found.push({ emoji, score: total, order })
  }
  return found
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((f) => f.emoji)
}
