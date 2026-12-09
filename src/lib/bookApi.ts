import { bestCover } from './covers'
import { chooseGenre } from './genres'

export type BookLookupResult = {
  title: string | null
  author: string | null
  pageCount: number | null
  genre: string | null
  coverUrl: string | null
  openLibraryId: string | null
  synopsis: string | null
  goodreadsId: string | null
  amazonAsin: string | null
}

type OpenLibraryDoc = {
  title?: string
  author_name?: string[]
  number_of_pages_median?: number
  subject?: string[]
  first_publish_year?: number
  cover_i?: number
  key?: string
}

type OpenLibrarySearchResponse = {
  docs?: OpenLibraryDoc[]
}

type OpenLibraryEdition = {
  title?: string
  languages?: { key: string }[]
  identifiers?: { goodreads?: string[]; amazon?: string[] }
}

type OpenLibraryEditionsResponse = {
  entries?: OpenLibraryEdition[]
}

type AppleBook = { trackName?: string; artistName?: string; genres?: string[] }

/** Apple Books' genres for a book (most specific first), if it can be found. */
async function getAppleGenres(title: string, author: string | null): Promise<string[]> {
  const term = encodeURIComponent(`${title} ${author ?? ''}`.trim())
  const res = await fetch(
    `https://itunes.apple.com/search?term=${term}&entity=ebook&limit=8&country=us`
  )
  if (!res.ok) return []
  const data: { results?: AppleBook[] } = await res.json()

  const simplify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const wantedTitle = simplify(title.replace(/[:(].*$/, ''))
  const lastName = simplify(author ?? '').split(' ').pop()
  const match = (data.results ?? []).find(
    (r) =>
      simplify(r.trackName ?? '').startsWith(wantedTitle) &&
      (!lastName || simplify(r.artistName ?? '').includes(lastName))
  )
  return match?.genres ?? []
}

// Fraction of words starting with an uppercase letter, used to prefer
// "The Vegetarian" over a lowercased variant like "The vegetarian".
function titleCaseScore(title: string): number {
  const words = title.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 0
  const capitalized = words.filter((w) => /^[A-Z]/.test(w)).length
  return capitalized / words.length
}

async function getEditions(workKey: string): Promise<OpenLibraryEdition[]> {
  const res = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=50`)
  if (!res.ok) return []

  const data: OpenLibraryEditionsResponse = await res.json()
  return data.entries ?? []
}

// Open Library's search "title" is the work's title, often in its original
// language (e.g. the Korean title for "The Vegetarian"). Look through the
// work's editions for one in English and use its title instead.
function getEnglishTitle(editions: OpenLibraryEdition[]): string | null {
  const englishTitles = editions
    .filter((e) => e.languages?.some((l) => l.key === '/languages/eng') && e.title)
    .map((e) => e.title as string)

  if (englishTitles.length === 0) return null

  return englishTitles.sort((a, b) => titleCaseScore(b) - titleCaseScore(a))[0]
}

// Real Amazon ASINs (as opposed to ISBNs that Open Library sometimes lists
// under the same "amazon" identifier field) start with a letter, e.g. "B00...".
// Only these reliably resolve to a product page on amazon.com.
const ASIN_FORMAT = /^B[A-Z0-9]{9}$/

// Find a Goodreads book ID and an Amazon ASIN from whichever edition lists them.
function getEditionLinks(editions: OpenLibraryEdition[]): {
  goodreadsId: string | null
  amazonAsin: string | null
} {
  let goodreadsId: string | null = null
  let amazonAsin: string | null = null

  for (const edition of editions) {
    if (!goodreadsId && edition.identifiers?.goodreads?.[0]) {
      goodreadsId = edition.identifiers.goodreads[0]
    }
    if (!amazonAsin) {
      const asin = edition.identifiers?.amazon?.find((id) => ASIN_FORMAT.test(id))
      if (asin) amazonAsin = asin
    }
    if (goodreadsId && amazonAsin) break
  }

  return { goodreadsId, amazonAsin }
}

// Open Library's search "title" is usually fine for works originally
// published in Latin-script languages (e.g. "Heart of Darkness" stays as-is).
// For non-Latin scripts (Hangul, CJK, Cyrillic, Greek, Arabic, Hebrew), the
// work title is often the original-language title, so look for an English
// edition title instead.
const NON_LATIN_SCRIPT =
  /\p{Script=Hangul}|\p{Script=Han}|\p{Script=Cyrillic}|\p{Script=Greek}|\p{Script=Arabic}|\p{Script=Hebrew}/u

type OpenLibraryWork = {
  description?: string | { value?: string }
}

async function getSynopsis(workKey: string): Promise<string | null> {
  const res = await fetch(`https://openlibrary.org${workKey}.json`)
  if (!res.ok) return null

  const data: OpenLibraryWork = await res.json()
  const description = data.description
  if (!description) return null

  const text = typeof description === 'string' ? description : description.value
  if (!text) return null

  // Strip Open Library's "([source][id])" attribution suffixes some
  // descriptions end with.
  return text.replace(/\s*\(source:.*?\)\s*$/i, '').trim()
}

export async function lookupBook(query: string): Promise<BookLookupResult | null> {
  if (!query.trim()) return null

  const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(
    query
  )}&limit=1&fields=title,author_name,number_of_pages_median,subject,first_publish_year,cover_i,key`

  const olRes = await fetch(olUrl)
  if (!olRes.ok) return null

  const data: OpenLibrarySearchResponse = await olRes.json()
  const doc = data.docs?.[0]
  if (!doc) return null

  const editions = doc.key ? await getEditions(doc.key) : []

  const englishTitle =
    doc.title && NON_LATIN_SCRIPT.test(doc.title) ? getEnglishTitle(editions) : null

  const synopsis = doc.key ? await getSynopsis(doc.key) : null
  const { goodreadsId, amazonAsin } = getEditionLinks(editions)

  const title = englishTitle ?? doc.title ?? null
  const author = doc.author_name?.[0] ?? null

  // Prefer a sharp, current-edition cover from Apple Books; fall back to the
  // large Open Library image.
  // Apple is also asked for its genres; a failure there just means the
  // genre is worked out from Open Library's subjects alone.
  const [appleCover, appleGenres] = title
    ? await Promise.all([bestCover(title, author), getAppleGenres(title, author).catch(() => [])])
    : [null, []]

  return {
    title,
    author,
    pageCount: doc.number_of_pages_median ?? null,
    genre: chooseGenre({
      appleGenres,
      subjects: doc.subject,
      firstPublishYear: doc.first_publish_year,
    }),
    coverUrl:
      appleCover ??
      (doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : null),
    openLibraryId: doc.key ?? null,
    synopsis,
    goodreadsId,
    amazonAsin,
  }
}
