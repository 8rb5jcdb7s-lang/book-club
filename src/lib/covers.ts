import { nameTokens, sameAuthor } from './names.ts'
// Finding good book covers.
//
// Two free sources, neither needing an API key:
//  - Apple Books (the iTunes Search API): sharp, current-edition covers that
//    can be requested at any size. The first choice.
//  - Open Library: more editions (including older ones), lower resolution.

export type CoverOption = {
  /** Full-size image to store on the book. */
  url: string
  /** Small version for the picker grid. */
  thumb: string
  source: 'Apple Books' | 'Open Library'
  /** What the result is, e.g. the edition's title and author. */
  label: string
  /** An edition in another language: only offered when asked for. */
  foreign?: boolean
}

export type AppleResult = {
  trackName?: string
  artistName?: string
  artworkUrl100?: string
  genres?: string[]
  description?: string
  price?: number
  userRatingCount?: number
}
type OpenLibraryDoc = { key?: string; title?: string; author_name?: string[]; cover_i?: number }

const COVER_SIZE = '600x600bb'
const THUMB_SIZE = '200x200bb'

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[:(\[—–-].*$/, '') // drop subtitles and series notes
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/^(the|a|an) /, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Apple's catalogue is full of study guides and summaries of famous books.
const NOT_THE_BOOK =
  /\b(summary|study guide|analysis|sparknotes|cliffsnotes|workbook|notes on|a guide to|conversation starters|trivia|book review|graphic novel|coloring book)\b/i

function appleArtwork(url: string, size: string): string {
  return url.replace(/\/\d+x\d+[a-z]*\.(jpg|png)$/i, `/${size}.$1`)
}

// One search per book serves both its cover and its details, and is
// remembered for a while: Apple turns callers away after a couple of dozen
// searches a minute, which a Goodreads import gets through quickly.
const appleSearches = new Map<string, Promise<AppleResult[]>>()

/** Apple Books' ebooks for a title and author, as Apple returns them. */
export function appleSearch(title: string, author: string | null): Promise<AppleResult[]> {
  const term = `${title} ${author ?? ''}`.trim()
  const known = appleSearches.get(term)
  if (known) return known

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=ebook&limit=25&country=us&lang=en_us`
  const search = (async () => {
    let res = await fetch(url)
    if (res.status === 403 || res.status === 429) {
      // Turned away for asking too often: one more try after a pause.
      await new Promise((resolve) => setTimeout(resolve, 1500))
      res = await fetch(url)
    }
    if (!res.ok) throw new Error('Apple Books is not answering')
    const data: { results?: AppleResult[] } = await res.json()
    return data.results ?? []
  })()
  // A failed search is forgotten, so the next ask tries again.
  search.catch(() => appleSearches.delete(term))
  if (appleSearches.size >= 300) appleSearches.clear()
  appleSearches.set(term, search)
  return search
}

// A publisher's edition of an out-of-copyright book costs a few dollars; the
// reprints with a made-up or plain-text cover are free or nearly so.
// Editions re-jacketed with the film poster or a streaming-service badge.
// Publishers say so in the edition's name, or at the top of its blurb ("NOW A
// MAJOR MOTION PICTURE"); either is reason enough to look for another jacket.
const TIE_IN_NAME = /\btie[- ]in\b|\b(movie|film|tv|television|netflix|hbo) (edition|cover)\b/i
const TIE_IN_BLURB = new RegExp(
  [
    '\\b(now|soon to be|coming soon as|basis (for|of)|inspiration for|adapted (into|as|for)) (an?|the)\\b[^.!]{0,80}?\\b(motion picture|movie|film|series|show|miniseries|drama)\\b',
    '\\btie[- ]in\\b',
    '\\b(netflix|hbo|hulu|apple tv\\+?|prime video|amazon prime|disney\\+?|peacock|paramount\\+?|showtime|starz|bbc|amc|fx) (original|series|film|movie|limited|show|drama|adaptation)',
  ].join('|'),
  'i'
)

// Apple names the artwork file after the edition's ISBN, whose first digits
// say where it was published: 978-0 and 978-1 are the English-language ones.
const FOREIGN_ISBN = /\/97[89](?![01])\d{10}[^/]*\.(jpg|png)\//i

/** Whether an Apple Books edition was published in another language. */
export function isForeignEdition(result: AppleResult): boolean {
  return FOREIGN_ISBN.test(result.artworkUrl100 ?? '')
}

// Book jackets are about two-thirds as wide as they are tall. Squarer or
// narrower pictures (audiobook art, a scan with its margins) sit oddly in a
// row of covers.
export const COVER_RATIO = { min: 0.6, max: 0.72 }

export function isCoverShaped(width: number, height: number): boolean {
  if (!width || !height) return false
  const ratio = width / height
  return ratio >= COVER_RATIO.min && ratio <= COVER_RATIO.max
}

/** Width and height of a JPEG or PNG from its first bytes, or null. */
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number) => (bytes[i] << 8) | bytes[i + 1]
  // PNG: fixed header, then IHDR with the two sizes.
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: (u16(16) << 16) | u16(18), height: (u16(20) << 16) | u16(22) }
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  // JPEG: walk the segments to the frame header.
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) return null
    const marker = bytes[i + 1]
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: u16(i + 7), height: u16(i + 5) }
    }
    i += 2 + u16(i + 2)
  }
  return null
}

/** Whether the picture at this address has a book jacket's proportions; null if unknown. */
async function coverShaped(url: string): Promise<boolean | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return null
    const size = imageSize(new Uint8Array(await res.arrayBuffer()))
    return size ? isCoverShaped(size.width, size.height) : null
  } catch {
    return null
  }
}

/** The first few candidates' best: sure, and shaped like a book jacket. */
async function firstWellShaped(covers: RankedCover[]): Promise<RankedCover | null> {
  const sure = covers.filter((cover) => cover.sure).slice(0, 4)
  for (const cover of sure) {
    // The small version is quick to fetch and has the same proportions.
    if ((await coverShaped(cover.thumb)) !== false) return cover
  }
  return sure[0] ?? null
}

/** Whether an Apple Books edition is dressed as the film or TV adaptation. */
export function isTieIn(result: AppleResult): boolean {
  return (
    TIE_IN_NAME.test(result.trackName ?? '') ||
    TIE_IN_BLURB.test((result.description ?? '').replace(/<[^>]+>/g, ' '))
  )
}

const PUBLISHER_PRICE = 3.99
const ENOUGH_RATINGS = 5

type RankedCover = CoverOption & {
  /** False when it may well be a reprint with a generic cover. */
  sure: boolean
  /** The film or TV adaptation's jacket, or a foreign edition: never chosen automatically. */
  tieIn: boolean
}

/**
 * Apple's editions of a book, the one most likely to carry the jacket people
 * know first: the right title and author, then the edition most readers have
 * rated. For a classic that anyone may reprint, only a publisher's edition
 * that people have actually rated counts as a sure thing.
 */
export function rankAppleCovers(
  results: AppleResult[],
  title: string,
  author: string | null
): RankedCover[] {
  const wantedTitle = normalize(title)
  const hasAuthor = nameTokens(author ?? '').length > 0

  const fits: { result: AppleResult; titleExact: boolean }[] = []
  for (const result of results) {
    if (!result.artworkUrl100 || !result.trackName) continue
    if (NOT_THE_BOOK.test(result.trackName)) continue

    const gotTitle = normalize(result.trackName)
    const titleExact = gotTitle === wantedTitle
    const titleClose = gotTitle.startsWith(wantedTitle) || wantedTitle.startsWith(gotTitle)
    if (!titleExact && !titleClose) continue

    // Any of the listed authors will do ("Neil Gaiman & Terry Pratchett").
    // With an author to go on, a different author means a different book.
    if (hasAuthor && !sameAuthor(author, (result.artistName ?? '').split(/\s*(?:&|,| and )\s*/)))
      continue
    fits.push({ result, titleExact })
  }

  // Free editions on offer mean the book is out of copyright.
  const reprinted = fits.some((f) => f.result.price === 0)
  const ranked = fits.map(({ result, titleExact }, order) => {
    const ratings = result.userRatingCount ?? 0
    const price = result.price ?? 0
    // Never chosen automatically: the adaptation's jacket, or another language's.
    const foreign = isForeignEdition(result)
    const tieIn = isTieIn(result) || foreign
    const sure =
      !tieIn &&
      (reprinted
        ? price >= PUBLISHER_PRICE && ratings >= ENOUGH_RATINGS
        : price > 0 || ratings >= ENOUGH_RATINGS)
    return {
      order,
      titleExact,
      ratings,
      option: {
        url: appleArtwork(result.artworkUrl100!, COVER_SIZE),
        thumb: appleArtwork(result.artworkUrl100!, THUMB_SIZE),
        source: 'Apple Books' as const,
        label: `${result.trackName}${result.artistName ? ` — ${result.artistName}` : ''}`,
        sure,
        tieIn,
        foreign,
      },
    }
  })
  ranked.sort(
    (a, b) =>
      Number(b.option.sure) - Number(a.option.sure) ||
      Number(b.titleExact) - Number(a.titleExact) ||
      b.ratings - a.ratings ||
      a.order - b.order
  )
  return ranked.map((r) => r.option)
}

async function searchApple(title: string, author: string | null): Promise<RankedCover[]> {
  return rankAppleCovers(await appleSearch(title, author), title, author)
}

function openLibraryCover(id: number): CoverOption {
  return {
    url: `https://covers.openlibrary.org/b/id/${id}-L.jpg`,
    thumb: `https://covers.openlibrary.org/b/id/${id}-M.jpg`,
    source: 'Open Library',
    label: 'Open Library edition',
  }
}

async function searchOpenLibrary(title: string, author: string | null): Promise<CoverOption[]> {
  const params = new URLSearchParams({ title, limit: '5', fields: 'key,title,author_name,cover_i' })
  if (author) params.set('author', author)
  const res = await fetch(`https://openlibrary.org/search.json?${params}`)
  if (!res.ok) return []
  const data: { docs?: OpenLibraryDoc[] } = await res.json()
  const docs = data.docs ?? []

  const ids: number[] = []
  for (const doc of docs) if (doc.cover_i) ids.push(doc.cover_i)

  // The best-matching work usually has many editions, each with its own cover.
  const workKey = docs[0]?.key
  if (workKey) {
    try {
      const editionsRes = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=40`)
      if (editionsRes.ok) {
        const editions: { entries?: { covers?: number[]; languages?: { key: string }[] }[] } =
          await editionsRes.json()
        for (const edition of editions.entries ?? []) {
          const english =
            !edition.languages || edition.languages.some((l) => l.key === '/languages/eng')
          const id = edition.covers?.find((c) => c > 0)
          if (english && id) ids.push(id)
        }
      }
    } catch {
      // Editions are a bonus; the search results alone are fine.
    }
  }

  return [...new Set(ids)].slice(0, 14).map(openLibraryCover)
}

const within = <T>(ms: number, work: Promise<T>): Promise<T | null> =>
  Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))])

/**
 * Every cover we can find for a book, best candidates first. Apple answers in
 * a fraction of the time Open Library takes, so `onEarly` is handed Apple's
 * covers the moment they arrive, and the full list follows.
 */
export async function searchCovers(
  title: string,
  author: string | null,
  onEarly?: (covers: CoverOption[]) => void
): Promise<CoverOption[]> {
  if (!title.trim()) return []

  // English editions first; other languages last, for the picker to hold back.
  const arrange = (apple: RankedCover[], openLibrary: CoverOption[]) => {
    const seen = new Set<string>()
    const ours = apple.filter((cover) => !cover.foreign).slice(0, 10)
    const theirs = apple.filter((cover) => cover.foreign).slice(0, 6)
    return [...ours, ...openLibrary, ...theirs].filter((option) => {
      if (seen.has(option.url)) return false
      seen.add(option.url)
      return true
    })
  }

  let complete = false
  const appleSearch = searchApple(title, author)
    .catch(() => [] as RankedCover[])
    .then((apple) => {
      if (!complete && apple.length > 0) onEarly?.(arrange(apple, []))
      return apple
    })
  // Open Library on a slow day isn't worth holding everything up for.
  const openLibrarySearch = within(
    8000,
    searchOpenLibrary(title, author).catch(() => [] as CoverOption[])
  )
  const [apple, openLibrary] = await Promise.all([appleSearch, openLibrarySearch])
  complete = true
  return arrange(apple, openLibrary ?? [])
}

/**
 * A cover for a book that arrives as just a title and author (a Goodreads
 * import), found the way the rest of the site finds them: Apple Books first,
 * then Open Library's most-read match. Null when neither knows the book.
 */
export async function lookUpCover(title: string, author: string | null): Promise<string | null> {
  // Subtitles and series notes trip the searches up.
  const main = title.replace(/\s*[:(\[].*$/, '').trim() || title
  const apple = await within(
    5000,
    searchApple(main, author).catch(() => [])
  )
  const chosen = apple ? await firstWellShaped(apple) : null
  if (chosen) return chosen.url

  const params = new URLSearchParams({
    title: main,
    limit: '3',
    fields: 'cover_i',
    sort: 'readinglog',
  })
  if (author) params.set('author', author)
  const docs = await within(
    6000,
    fetch(`https://openlibrary.org/search.json?${params}`)
      .then((res) => (res.ok ? res.json() : { docs: [] }))
      .then((data: { docs?: OpenLibraryDoc[] }) => data.docs ?? [])
      .catch(() => [] as OpenLibraryDoc[])
  )
  const id = docs?.find((doc) => doc.cover_i)?.cover_i
  // An Apple edition we were unsure of still beats no cover at all.
  return id
    ? `https://covers.openlibrary.org/b/id/${id}-L.jpg`
    : (apple?.find((cover) => !cover.tieIn)?.url ?? null)
}

/**
 * The single best cover for a book, or null if nothing matched: Apple's when
 * it's surely the real jacket, else the one given (the catalogue's own), else
 * whatever Apple has.
 */
export async function bestCover(
  title: string,
  author: string | null,
  fallback: string | null = null
): Promise<string | null> {
  const apple = await searchApple(title, author).catch(() => [])
  const chosen = await firstWellShaped(apple)
  return chosen?.url ?? fallback ?? apple.find((cover) => !cover.tieIn)?.url ?? null
}

/**
 * Open Library covers were originally saved at medium size (180px wide).
 * The large version of the same image is roughly twice as sharp.
 */
export function sharperCoverUrl(url: string): string {
  return url.replace(
    /^(https?:\/\/covers\.openlibrary\.org\/b\/[a-z]+\/[^/]+)-[SM]\.jpg$/i,
    '$1-L.jpg'
  )
}

export type CoverSize = 'sm' | 'md' | 'lg'

// The longest side, in pixels, to ask for: enough for a small thumbnail, a
// shelf of covers, and the big one on a book's own page (all at phone-screen
// sharpness).
const SIZE_PX: Record<CoverSize, number> = { sm: 200, md: 400, lg: 800 }

/**
 * The same cover at a size that suits where it's shown. Apple's image server
 * resizes (and converts to the much smaller WebP format) on request; other
 * sources are returned as they are.
 */
export function sizedCoverUrl(url: string, size: CoverSize): string {
  const px = SIZE_PX[size]
  if (/^https:\/\/[a-z0-9-]+\.mzstatic\.com\//i.test(url)) {
    return url.replace(/\/\d+x\d+bb\.(?:jpe?g|png|webp)$/i, `/${px}x${px}bb.webp`)
  }
  return sharperCoverUrl(url)
}
