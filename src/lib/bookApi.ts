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

type OpenLibraryEdition = {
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

async function getEditions(workKey: string): Promise<OpenLibraryEdition[]> {
  const res = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=50`)
  if (!res.ok) return []

  const data: OpenLibraryEditionsResponse = await res.json()
  return data.entries ?? []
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

/** One candidate from a title search, enough to tell editions of an idea apart. */
export type BookMatch = {
  /** Open Library work key, e.g. "/works/OL123W". */
  key: string
  title: string
  author: string | null
  year: number | null
  pageCount: number | null
  /** Small cover for the results list. */
  thumbUrl: string | null
  coverId: number | null
  subjects: string[]
}

type SearchDoc = OpenLibraryDoc & {
  edition_count?: number
  /** How many Open Library readers have shelved it: a popularity signal. */
  readinglog_count?: number
  editions?: { docs?: { title?: string }[] }
}

// Study guides and summaries of famous books crowd out the books themselves.
const NOT_THE_BOOK =
  /\b(summary|study guide|analysis of|sparknotes|cliffsnotes|workbook|conversation starters|book review)\b/i

function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean)
}

/**
 * A title boiled down for comparing: no subtitle, no leading "the"/"a", so
 * "glass castle" is an exact match for "The Glass Castle: A Memoir".
 */
function titleKey(text: string): string {
  return words(text.replace(/\s*[:(\[—–].*$/, '')).join(' ').replace(/^(the|a|an) /, '')
}

/**
 * Books matching what someone typed, best guess first, for them to choose
 * from. Open Library's own ranking happily puts a book that merely mentions
 * the word above one that is called it (searching "Rejection" used to return
 * a self-help book first), so results are re-ranked by how well the *title*
 * matches.
 */
export async function searchBooks(query: string, signal?: AbortSignal): Promise<BookMatch[]> {
  const wanted = words(query)
  if (wanted.length === 0) return []

  // Two searches at once: the general one (finds books by any wording, and
  // by author), and a title-only one ordered by how many readers have shelved
  // the book, which is what surfaces the famous book among namesakes.
  const fields =
    'key,title,author_name,first_publish_year,number_of_pages_median,subject,cover_i,edition_count,readinglog_count,editions,editions.title'
  const encoded = encodeURIComponent(query.trim())
  const fetchDocs = async (params: string): Promise<SearchDoc[]> => {
    const res = await fetch(
      `https://openlibrary.org/search.json?${params}&lang=en&fields=${fields}`,
      { signal }
    )
    if (!res.ok) throw new Error('Search failed')
    const data: { docs?: SearchDoc[] } = await res.json()
    return data.docs ?? []
  }
  const [general, popular] = await Promise.all([
    fetchDocs(`q=${encoded}&limit=20`),
    // Only a bonus: if it fails, the general results still stand.
    fetchDocs(`title=${encoded}&sort=readinglog&limit=8`).catch((error) => {
      if (signal?.aborted) throw error
      return []
    }),
  ])
  // Where both searches found a book, keep the title-search copy: its
  // edition title is the one that matched the title typed.
  const docs = [
    ...general.map((g) => popular.find((p) => p.key === g.key) ?? g),
    ...popular.filter((p) => !general.some((g) => g.key === p.key)),
  ]

  const seen = new Set<string>()
  const ranked: { match: BookMatch; score: number; order: number }[] = []
  docs.forEach((doc, order) => {
    // With lang=en the search hands back the English edition's title for
    // works first published in another language.
    // (An edition can be a study guide of the book; then use the work's title.)
    const editionTitle = doc.editions?.docs?.[0]?.title
    const title = editionTitle && !NOT_THE_BOOK.test(editionTitle) ? editionTitle : doc.title
    if (!doc.key || !title || NOT_THE_BOOK.test(title)) return
    const author = doc.author_name?.[0] ?? null
    if (author && /sparknotes|cliffsnotes|summary/i.test(author)) return

    const identity = `${words(title).join(' ')}|${words(author ?? '').join(' ')}`
    if (seen.has(identity)) return
    seen.add(identity)

    const titleWords = words(title)
    const authorWords = words(author ?? '')
    const inTitle = wanted.filter((w) => titleWords.some((t) => t.startsWith(w))).length
    const inAuthor = wanted.filter((w) => authorWords.includes(w)).length
    const exact = titleKey(title) === titleKey(query)
    const startsWith = titleKey(title).startsWith(titleKey(query))
    const everyWordFound = inTitle + inAuthor >= wanted.length
    const score =
      (exact ? 100 : startsWith ? 60 : 0) +
      (everyWordFound ? 30 : 0) +
      (inTitle / wanted.length) * 20 +
      // Among books with the same name: the one more readers have shelved,
      // that has a cover, and that Open Library ranks higher is usually it.
      Math.log10(1 + (doc.readinglog_count ?? 0)) * 6 +
      (doc.cover_i ? 3 : 0) -
      Math.min(order, 20) * 0.3

    ranked.push({
      order,
      score,
      match: {
        key: doc.key,
        title,
        author,
        year: doc.first_publish_year ?? null,
        pageCount: doc.number_of_pages_median ?? null,
        thumbUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
        coverId: doc.cover_i ?? null,
        subjects: (doc.subject ?? []).slice(0, 60),
      },
    })
  })

  return ranked
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, 6)
    .map((r) => r.match)
}

/** Fills in everything else about a book someone picked from the search. */
export async function bookDetails(match: BookMatch): Promise<BookLookupResult> {
  const [editions, synopsis, appleCover, appleGenres] = await Promise.all([
    getEditions(match.key).catch(() => []),
    getSynopsis(match.key).catch(() => null),
    // Prefer a sharp, current-edition cover from Apple Books; fall back to
    // the large Open Library image.
    bestCover(match.title, match.author).catch(() => null),
    // Without Apple's genres, the genre is worked out from the subjects alone.
    getAppleGenres(match.title, match.author).catch(() => []),
  ])
  const { goodreadsId, amazonAsin } = getEditionLinks(editions)

  return {
    title: match.title,
    author: match.author,
    pageCount: match.pageCount,
    genre: chooseGenre({
      appleGenres,
      subjects: match.subjects,
      firstPublishYear: match.year,
    }),
    coverUrl:
      appleCover ??
      (match.coverId ? `https://covers.openlibrary.org/b/id/${match.coverId}-L.jpg` : null),
    openLibraryId: match.key,
    synopsis,
    goodreadsId,
    amazonAsin,
  }
}
