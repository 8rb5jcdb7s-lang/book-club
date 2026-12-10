// Comparing and choosing people's names across catalogues, which disagree
// about script (村上春樹 / Haruki Murakami), accents (Nesbø / Nesbo), order
// (Liu Cixin / Cixin Liu), initials (J.R.R. / John Ronald Reuel) and suffixes
// (Kurt Vonnegut Jr.). Kept free of imports so it can be checked on its own.

// Letters that Unicode doesn't split into a base letter plus an accent.
const SPECIAL: Record<string, string> = {
  ø: 'o',
  æ: 'ae',
  œ: 'oe',
  ß: 'ss',
  đ: 'd',
  ð: 'd',
  ł: 'l',
  þ: 'th',
  ı: 'i',
}

/** Lower-cased with accents and special letters reduced to plain a-z. */
export function foldText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[øæœßđðłþı]/g, (ch) => SPECIAL[ch] ?? ch)
}

const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md', 'dr', 'mr', 'mrs', 'ms'])

/** The words of a name that identify the person: no initials, titles or "Jr.". */
export function nameTokens(name: string): string[] {
  return foldText(name)
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((word) => word.length > 1 && !SUFFIXES.has(word))
}

/** At most one letter added, dropped or swapped for another. */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1
  let x = a.length - 1
  let y = b.length - 1
  while (x >= i && y >= i && a[x] === b[y]) {
    x -= 1
    y -= 1
  }
  return x - i + 1 <= 1 && y - i + 1 <= 1
}

/**
 * Transliterations differ by a letter: "Knausgaard" and "Knausgard",
 * "Dostoevsky" and "Dostoyevsky". Only for longer words, where a one-letter
 * difference is a spelling and not another name.
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 6 || a[0] !== b[0]) return false
  const squeeze = (w: string) => w.replace(/(.)\1+/g, '$1').replace(/[yj]/g, 'i')
  return nearly(squeeze(a), squeeze(b))
}

/**
 * Whether a name refers to the same person as any of the candidates (a
 * catalogue's main name plus its alternative spellings). Word order doesn't
 * matter, and the shorter name only has to be contained in the longer one,
 * so "Tolkien" matches "J.R.R. Tolkien" and "Murakami Haruki" matches
 * "Haruki Murakami". Names with nothing to compare (another script, or
 * missing) never match.
 */
export function sameAuthor(
  name: string | null | undefined,
  candidates: (string | null | undefined)[]
): boolean {
  const wanted = nameTokens(name ?? '')
  if (wanted.length === 0) return false
  return candidates.some((candidate) => {
    const got = nameTokens(candidate ?? '')
    if (got.length === 0) return false
    const [short, long] = wanted.length <= got.length ? [wanted, got] : [got, wanted]
    return short.every((word) => long.some((other) => sameWord(word, other)))
  })
}

const isLatin = (text: string) => /[a-z]/i.test(text) && !/[^\u0000-ɏḀ-ỿ]/.test(text)

/**
 * The name to show for an author: the catalogue's own when it's in Latin
 * letters, otherwise the best of its alternative spellings ("Haruki
 * Murakami" for 村上春樹). Shouted, punctuated and catalogue-style variants
 * ("MURAKAMI, Haruki") lose to a plainly written one.
 */
export function displayAuthor(names: string[], alternatives: string[] = []): string | null {
  const main = names.find(isLatin)
  if (main) return main.replace(/\s+/g, ' ').trim()
  const tidy = alternatives
    .filter(isLatin)
    .map((name) => name.replace(/\s+/g, ' ').trim())
    .filter(
      (name) =>
        !/[;,()\d]/.test(name) && nameTokens(name).length >= 2 && nameTokens(name).length <= 3
    )
  const plain = tidy.filter((name) => name !== name.toUpperCase() && !/\b[A-Z]{3,}\b/.test(name))
  // The spelling the most variants agree on, whatever order they put it in.
  const votes = new Map<string, number>()
  for (const name of tidy) {
    const key = nameTokens(name).sort().join(' ')
    votes.set(key, (votes.get(key) ?? 0) + 1)
  }
  const pool = plain.length > 0 ? plain : tidy
  const key = (name: string) => nameTokens(name).sort().join(' ')
  const most = Math.max(0, ...pool.map((name) => votes.get(key(name)) ?? 0))
  const leading = pool.filter((name) => (votes.get(key(name)) ?? 0) === most)
  // Catalogues that write "MURAKAMI Haruki" are marking the family name;
  // in English it goes last. Failing that clue, alphabetical keeps the
  // answer the same from one search to the next.
  const family = new Set(
    alternatives
      .filter((name) => name !== name.toUpperCase())
      .flatMap((name) => name.match(/\b\p{Lu}{3,}\b/gu) ?? [])
      .map((word) => foldText(word))
  )
  const best = [...leading].sort((a, b) => {
    const familyLast = (name: string) => (family.has(nameTokens(name).pop() ?? '') ? 0 : 1)
    return familyLast(a) - familyLast(b) || a.localeCompare(b)
  })[0]
  return best ?? names[0] ?? null
}
