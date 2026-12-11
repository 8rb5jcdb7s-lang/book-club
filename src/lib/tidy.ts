// One house style for book titles and author names, whichever catalogue or
// import they came from. Kept free of imports so it can be checked on its own.

// Words that stay lower-case inside a title.
const SMALL = new Set(
  'a an and as at but by en for from if in into nor of on or over per the to v via vs with'.split(
    ' '
  )
)

const AMBIGUOUS = new Set(['in', 'on', 'over', 'to', 'by', 'as', 'if', 'at', 'per'])

const hasLetters = (word: string) => /\p{L}/u.test(word)
const upperFirst = (word: string) =>
  word.replace(/\p{L}/u, (letter) => letter.toLocaleUpperCase('en'))

/** Typographic apostrophes and quotes, single spaces, no stray ends. */
function tidyPunctuation(text: string): string {
  return (
    text
      .replace(/\s+/g, ' ')
      .trim()
      // An apostrophe inside or after a word: don’t, readers’.
      .replace(/(?<=\p{L}|\d)['‘`´]/gu, '’')
      // A leading one stands for dropped letters: ’Salem’s Lot.
      .replace(/(^|[\s(])['‘`´](?=\p{L})/gu, '$1’')
      .replace(/\s+([,;:!?])/g, '$1')
  )
}

/**
 * A title in title case: "the sirens of titan" and "THE SIRENS OF TITAN"
 * both become "The Sirens of Titan". Words that already carry their own
 * capitals (McCarthy, OpenAI, FBI, iPhone, II) are left alone, so this only
 * ever repairs; it doesn't flatten.
 */
export function tidyTitle(raw: string): string {
  // A colon or dash left dangling where a subtitle was cut off says nothing.
  const text = tidyPunctuation(raw).replace(/\s*[:;,–—-]+$/, '')
  if (!text) return text
  const letters = text.replace(/[^\p{L}]/gu, '')
  // A title shouted throughout carries no information in its capitals.
  const shouted = letters.length > 3 && letters === letters.toLocaleUpperCase('en')
  const words = text.split(' ')
  // Sentence case or all lower case: fewer than half the longer words are capitalised.
  const long = words.filter((w) => w.replace(/[^\p{L}]/gu, '').length > 3)
  const flat =
    shouted || long.filter((w) => /^\P{L}*\p{Lu}/u.test(w)).length * 2 < Math.max(1, long.length)

  let startsPart = true // first word, or first after a colon, dash or full stop
  const cased = words.map((word, index) => {
    const isLast = index === words.length - 1
    const first = startsPart
    startsPart = /[:—–.!?]["”’)]?$/.test(word) || word === '-' || word === '—' || word === '–'
    if (!hasLetters(word)) return word

    const fixPiece = (piece: string, lead: boolean): string => {
      if (!hasLetters(piece)) return piece
      const bare = piece.replace(/[^\p{L}\p{N}’]/gu, '')
      const lower = piece.toLocaleLowerCase('en')
      const isLower = piece === lower
      const isUpper = piece === piece.toLocaleUpperCase('en')
      const key = bare.toLocaleLowerCase('en')
      const small = SMALL.has(key)
      // "In", "On", "Over" are sometimes the stressed word (Came In, Hold
      // On); a catalogue that capitalised one in a properly cased title is trusted.
      const trusted = AMBIGUOUS.has(key) && !isLower && !flat
      if (small && !lead && !isLast && !trusted) {
        // "Of", "The" mid-title drop to lower case; "A" stays if shouted on purpose (Vitamin A).
        return isUpper && bare.length === 1 && !shouted ? piece : lower
      }
      if (isLower || (shouted && isUpper)) return upperFirst(lower)
      return piece // mixed case or an acronym: the catalogue knew what it meant
    }

    // Each half of a hyphenated word is capitalised: Wind-Up, Three-Body.
    return word
      .split('-')
      .map((piece, i) => fixPiece(piece, first && i === 0))
      .join('-')
  })
  return cased.join(' ')
}

const SUFFIX = /^(jr|sr)\.?$/i

/**
 * An author's name in one style: single spaces, initials closed up with
 * full stops ("J.R.R. Tolkien", "James S.A. Corey"), "Jr." with its full
 * stop and no comma, and proper capitals when the catalogue gave the name
 * all in lower or upper case. Particles and unusual capitals in a
 * mixed-case name (le Carré, McConaughey, VanderMeer) are kept.
 */
export function tidyAuthor(raw: string | null | undefined): string | null {
  let name = tidyPunctuation(raw ?? '')
  if (!name) return null
  const letters = name.replace(/[^\p{L}]/gu, '')
  const flat =
    letters.length > 1 &&
    (letters === letters.toLocaleLowerCase('en') || letters === letters.toLocaleUpperCase('en'))

  // A lone capital before another word is an initial: "Philip K Dick",
  // "J R R Tolkien". (A final one is a name: "Malcolm X".)
  name = name.replace(/(?<![\p{L}’.])(\p{Lu})(?=\s+\p{L})/gu, '$1.')
  // Initials close up: "J. R. R." becomes "J.R.R."
  name = name.replace(/(\p{L}\.)\s+(?=\p{L}\.)/gu, '$1')

  const words = name
    .replace(/,\s*(?=(jr|sr)\.?$)/i, ' ')
    .split(' ')
    .map((word) => {
      if (SUFFIX.test(word)) return `${upperFirst(word.replace(/\.$/, '').toLowerCase())}.`
      if (!flat) return word
      // Capitalise each part: "mary-kate o’brien" -> "Mary-Kate O’Brien".
      return word
        .toLocaleLowerCase('en')
        .replace(
          /(^|[-’.])(\p{L})/gu,
          (_m, lead: string, l: string) => lead + l.toLocaleUpperCase('en')
        )
    })
  return words.join(' ')
}
