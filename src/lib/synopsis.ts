import { nameTokens, sameAuthor } from './names.ts'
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
  text = text.split(
    /\n\s*(?:\*\*)?(?:also contained in|contains|contained in|see also|sources?)\b[^\n]*:/i
  )[0]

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
  'the and of a to in is that it for with as his her was on by an from their who but this are be at has have he she they not or one into when what'.split(
    ' '
  )
)

/** Whether a blurb reads as English (Apple also lists translated editions). */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-zà-ÿ']+/g) ?? []
  if (words.length < 20) return false
  // Other languages share a few of these words (in, is, a) but land well under this.
  return words.filter((w) => ENGLISH_WORDS.has(w)).length / words.length > 0.16
}

const PRAISE =
  /best\s?sell|best books?\b|great american novels?|\bone of (?:the|time|npr|amazon|barack)|commemorative|in celebration of|favou?rite books?\b|book of the year|books of the year|editors'? choice|critics'? pick|essential read|must-read|will be reading|books you|\bnamed an? |\bwinner\b|\bwinning\b|finalist|(?:long|short)-?listed|\bprize\b|\baward\b|anniversary edition|most anticipated|notable books?|inspiration for|netflix|miniseries|motion picture|now a (?:major|hulu|series|film)|editorial reviews?|book club pick|\bedition\b|new introduction|new foreword/i

// "Book two is available now!" and the like, wherever they turn up.
const PLUGS =
  /[^.!?\n]*\b(?:is available now|available for pre-?order|coming soon)\b[^.!?\n]*[.!?]\s*/gi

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

function simplify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** A title without its subtitle or a leading "The" / "A" / "An". */
function coreTitle(title: string): string {
  return simplify(title.replace(/[:(].*$/, '')).replace(/^(?:the|an?) /, '')
}

/**
 * Apple stars out rude words in titles ("B******t Jobs"). Where a starred
 * word fits a word of the title we're after, read it as that word.
 */
function uncensor(gotTitle: string, title: string): string {
  if (!gotTitle.includes('*')) return gotTitle
  const words = title.split(/\s+/)
  return gotTitle
    .split(/\s+/)
    .map((word) => {
      if (!word.includes('*')) return word
      const shape = new RegExp(`^${word.replace(/[^\w*]/g, '').replace(/\*+/g, '\\w+')}$`, 'i')
      return words.find((w) => shape.test(w.replace(/[^\w]/g, ''))) ?? word
    })
    .join(' ')
}

/**
 * Whether a search result from a bookshop is the book we mean: its title
 * starts with ours, and its author shares our author's last name.
 */
export function matchesBook(
  title: string,
  author: string | null,
  gotTitle: string | null | undefined,
  gotAuthor: string | null | undefined
): boolean {
  const wanted = coreTitle(title)
  if (!wanted || !coreTitle(uncensor(gotTitle ?? '', title)).startsWith(wanted)) return false
  // No author to go on, or the same person under any spelling or co-credit.
  return (
    nameTokens(author ?? '').length === 0 ||
    sameAuthor(author, (gotAuthor ?? '').split(/\s*(?:&|,| and )\s*/))
  )
}

/**
 * Chooses between the synopses the different sources came back with, given
 * best source first: the first that's a proper length, or failing that the
 * longest of whatever there is.
 */
export function chooseSynopsis(candidates: (string | null | undefined)[]): string | null {
  const found = candidates.filter((c): c is string => Boolean(c && c.trim()))
  return (
    found.find((c) => c.length >= 400) ?? [...found].sort((a, b) => b.length - a.length)[0] ?? null
  )
}
