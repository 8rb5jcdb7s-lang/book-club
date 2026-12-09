const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}

/**
 * Tidies a synopsis from Apple Books (HTML) or Open Library (Markdown with
 * link lists and source notes tacked on) into plain paragraphs.
 */
export function cleanSynopsis(raw: string | null | undefined): string | null {
  if (!raw) return null
  let text = raw.replace(/\r\n?/g, '\n')

  // HTML: line breaks and paragraphs become newlines, other tags go.
  text = text
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h\d)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)

  // Open Library: everything after a rule, or from a "see also" style list on,
  // is housekeeping rather than synopsis.
  text = text.split(/\n\s*(?:-{3,}|\*{3,}|_{3,})\s*(?:\n|$)/)[0]
  text = text.split(/\n\s*(?:\*\*)?(?:also contained in|contains|contained in|see also|sources?)\b[^\n]*:/i)[0]

  text = text
    // "[1]: https://…" reference definitions and "([source][1])" notes
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')
    .replace(/\(?\[source\]\[[^\]]*\]\)?/gi, '')
    .replace(/\s*\(source:[^)]*\)/gi, '')
    // Markdown links keep their text; bare links go.
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)[^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/\(?https?:\/\/\S+\)?/g, '')
    // Markdown emphasis and headings
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')

  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return text || null
}

const ENGLISH_WORDS = new Set(
  'the and of a to in is that it for with as his her was on by an from their who but this are be at has have he she they not or one into when what'.split(' ')
)

/** Whether a blurb reads as English (Apple also lists translated editions). */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-zà-ÿ']+/g) ?? []
  if (words.length < 20) return false
  return words.filter((w) => ENGLISH_WORDS.has(w)).length / words.length > 0.25
}

const PRAISE =
  /best\s?sell|best books?\b|favou?rite books?\b|book of the year|books of the year|editors'? choice|critics'? pick|essential read|must-read|will be reading|books you|\bnamed an? |\bwinner\b|\bwinning\b|finalist|(?:long|short)-?listed|\bprize\b|\baward\b|anniversary edition|most anticipated|notable books?|inspiration for|netflix|miniseries|motion picture|now a (?:major|hulu|series|film)|editorial reviews?|book club pick|\bedition\b|new introduction|new foreword/i

// "Book two is available now!" and the like, wherever they turn up.
const PLUGS = /[^.!?\n]*\b(?:is available now|available for pre-?order|coming soon)\b[^.!?\n]*[.!?]\s*/gi

function isPraise(part: string): boolean {
  const text = part.trim()
  if (!text) return true
  // A pull quote: “…” —Someone, or a line that is one quotation.
  if (/^[“"«‘']/.test(text)) return true
  // Shouted lines, and short lines trading on prizes and lists.
  const letters = text.replace(/[^A-Za-z]/g, '')
  if (letters.length >= 8 && letters === letters.toUpperCase()) return true
  return text.length < 260 && PRAISE.test(text)
}

/**
 * Drops the accolades publishers pad a blurb with ("NEW YORK TIMES
 * BESTSELLER • …", review quotes, lists of prizes) so what's left is the
 * description itself.
 */
export function stripPraise(text: string): string {
  return text
    .replace(PLUGS, '')
    .split(/\n+/)
    .map((paragraph) =>
      // Accolades are often strung together on one line with bullets or bars.
      paragraph
        .split(/\s+[•|]\s+/)
        .filter((part) => !isPraise(part))
        .join(' ')
    )
    .filter(Boolean)
    .join('\n\n')
    .trim()
}

/**
 * The best synopsis among Apple Books' matching editions (given in Apple's
 * order, most relevant first): the first English one of a decent length once
 * the praise is removed, or failing that the first short one.
 */
export function pickBlurb(descriptions: (string | null | undefined)[]): string | null {
  const blurbs = descriptions
    .map((raw) => cleanSynopsis(raw))
    .filter((cleaned): cleaned is string => cleaned !== null && looksEnglish(cleaned))
    .map(stripPraise)
    .filter((blurb) => blurb.length >= 200 && blurb.length <= 3000 && looksEnglish(blurb))
  return blurbs.find((blurb) => blurb.length >= 400) ?? blurbs[0] ?? null
}
