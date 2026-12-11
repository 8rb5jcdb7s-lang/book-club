import { appleSearch, bestCover } from './covers'
import { chooseGenre } from './genres'
import { chooseSynopsis, cleanSynopsis, matchesBook, pickBlurb } from './synopsis'
import { displayAuthor, foldText, nameTokens, sameAuthor } from './names.ts'
import { tidyAuthor, tidyTitle } from './tidy.ts'
import { medianPages, type EditionPages } from './pageCount'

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
  publishYear: number | null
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

type OpenLibraryEdition = EditionPages & {
  identifiers?: { goodreads?: string[]; amazon?: string[] }
}

type OpenLibraryEditionsResponse = {
  entries?: OpenLibraryEdition[]
}

/**
 * What Apple Books knows about a book, if it can be found: its genres (most
 * specific first) and the publisher's description.
 */
async function getAppleBook(
  title: string,
  author: string | null
): Promise<{ genres: string[]; description: string | null }> {
  const results = await appleSearch(title, author).catch(() => [])
  const matches = results.filter((r) => matchesBook(title, author, r.trackName, r.artistName))
  // Without an author to check against, a same-titled book's blurb is too
  // easy to pick up by mistake.
  const description = author ? pickBlurb(matches.map((r) => r.description)) : null
  return { genres: matches[0]?.genres ?? [], description }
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

  return cleanSynopsis(text)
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
  /** Every spelling the catalogue has for the author, for telling people apart. */
  authorNames?: string[]
}

type SearchDoc = OpenLibraryDoc & {
  /** Other spellings of the authors' names, e.g. the romanised form. */
  author_alternative_name?: string[]
  edition_count?: number
  /** How many Open Library readers have shelved it: a popularity signal. */
  readinglog_count?: number
  editions?: { docs?: { title?: string; cover_i?: number }[] }
}

// Study guides and summaries of famous books crowd out the books themselves.
const NOT_THE_BOOK =
  /\b(summary|study guide|analysis of|sparknotes|cliffsnotes|workbook|conversation starters|book review)\b/i

// Retellings, abridgements and single volumes of a split-up book, which
// catalogues file as works of their own, sometimes under the adapter's name.
const NOT_THE_ORIGINAL =
  /\[adaptation\]|\((abridged|adapted|retold)\b[^)]*\)|\billustrated classics\b|\bclassics, stage \d|\bgraded readers?\b|\[\d+\/\d+\]/i

// Box sets, bundles and multi-book editions: the club reads one book at a
// time. Deliberately narrow, so real single books survive ("The New York
// Trilogy", "Collected Stories").
const NOT_ONE_BOOK = new RegExp(
  [
    'box(ed)?[- ]?set',
    'omnibus',
    'bundle',
    '\\d+[- ]books?\\b(?! of)', // "3-Book", "7 books"
    'books? (\\d+|one|i)\\s*(-|–|—|to|&|and|,)\\s*(\\d+|three|iii)', // "Books 1-3"
    'vol(ume)?s?\\.? \\d+\\s*(-|–|—|to|&|and)\\s*\\d+',
    'complete (series|collection|saga|trilogy|novels|chronicles)',
    '(series|saga|trilogy|novels|chronicles|books) (collection|set)\\b',
    'collection set',
    '\\d+ (novels|volumes|books) in (one|1)',
  ].join('|'),
  'i'
)

function words(text: string): string[] {
  return foldText(text)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter(Boolean)
}

/**
 * A title boiled down for comparing: no subtitle, no leading "the"/"a", so
 * "glass castle" is an exact match for "The Glass Castle: A Memoir".
 */
function titleKey(text: string): string {
  return words(text.replace(/\s*[:(\[—–].*$/, ''))
    .join(' ')
    .replace(/^(the|a|an) /, '')
}

// The edition that best fits the search: its English title and its own cover,
// which for a translated book is the English jacket and not the original's.
const EDITION_FIELDS = 'editions,editions.title,editions.cover_i'

const LEAN_FIELDS =
  'key,title,author_name,author_alternative_name,first_publish_year,number_of_pages_median,cover_i,readinglog_count'

/** Scores and orders search results by how well each title fits what was typed. */
function rankMatches(query: string, docs: SearchDoc[]): BookMatch[] {
  const wanted = words(query)
  const ranked: { match: BookMatch; score: number; order: number }[] = []
  docs.forEach((doc, order) => {
    // The title search hands back the English edition's title for works
    // first published in another language. (An edition can also be a study
    // guide of the book; then use the work's own title.)
    const bestEdition = doc.editions?.docs?.[0]?.title
    // An edition named in another script (基度山伯爵) is no use to someone who
    // typed in this one.
    const editionTitle = bestEdition && /\p{Script=Latin}/u.test(bestEdition) ? bestEdition : null
    // The matching edition's jacket, before the work's (often the original-language one).
    const coverId = doc.editions?.docs?.[0]?.cover_i ?? doc.cover_i ?? null
    const title =
      editionTitle && !NOT_THE_BOOK.test(editionTitle) && !NOT_ONE_BOOK.test(editionTitle)
        ? editionTitle
        : doc.title
    if (!doc.key || !title || NOT_THE_BOOK.test(title) || NOT_ONE_BOOK.test(title)) return
    if (NOT_THE_ORIGINAL.test(doc.title ?? '') || NOT_THE_ORIGINAL.test(title)) return
    // Authors filed under another script (村上春樹) are shown, and matched,
    // by the romanised name the catalogue also keeps.
    const authorNames = [...(doc.author_name ?? []), ...(doc.author_alternative_name ?? [])]
    const author = tidyAuthor(displayAuthor(doc.author_name ?? [], doc.author_alternative_name))
    if (author && /sparknotes|cliffsnotes|summary/i.test(author)) return

    const titleWords = words(title)
    const authorWords = [...new Set(authorNames.flatMap((name) => words(name)))]
    // Titles get typed with the spaces in different places ("green lights"
    // for "Greenlights"), so words are also looked for in the run-together title.
    const squashed = titleWords.join('')
    const inAuthor = wanted.filter((w) => authorWords.includes(w)).length
    const inTitle = wanted.filter(
      (w) =>
        titleWords.some((t) => t.startsWith(w)) ||
        (w.length >= 3 && !authorWords.includes(w) && squashed.includes(w))
    ).length
    const squash = (text: string) => titleKey(text).replace(/ /g, '')
    const exact = titleKey(title) === titleKey(query) || squash(title) === squash(query)
    // Someone's name typed in full: their books, most-read first.
    const byAuthor = wanted.length >= 2 && inAuthor === wanted.length
    const startsWith = titleKey(title).startsWith(titleKey(query))
    const everyWordFound = inTitle + inAuthor >= wanted.length
    const score =
      // For an author's name the title match is beside the point: their
      // most-read books lead.
      (byAuthor
        ? 140
        : (exact ? 100 : startsWith ? 60 : 0) +
          (everyWordFound ? 30 : 0) +
          (inTitle / wanted.length) * 20) +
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
        // Catalogue titles arrive in every style; ours is one.
        title: tidyTitle(title),
        author,
        year: doc.first_publish_year ?? null,
        // A length of a page or two is a cataloguing slip, not a book.
        pageCount: (doc.number_of_pages_median ?? 0) > 10 ? doc.number_of_pages_median! : null,
        thumbUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : null,
        coverId,
        authorNames,
      },
    })
  })

  ranked.sort((a, b) => b.score - a.score || a.order - b.order)

  // Best first, drop repeats: the same title by the same author (catalogues
  // list a book several times), or with no author when a credited copy exists.
  const kept: BookMatch[] = []
  const seenTitles = new Set<string>()
  const seenBooks = new Set<string>()
  for (const { match } of ranked) {
    const key = titleKey(match.title)
    const surname = nameTokens(match.author ?? '').pop() ?? ''
    if (seenBooks.has(`${key}|${surname}`) || (!surname && seenTitles.has(key))) continue
    seenBooks.add(`${key}|${surname}`)
    seenTitles.add(key)
    kept.push(match)
  }

  // "Hunger Games Trilogy" next to "The Hunger Games" is the box set of it.
  // (On its own, "The New York Trilogy" is just a book, and stays.)
  const titles = new Set(kept.map((m) => titleKey(m.title)))
  return kept
    .filter((m) => {
      const base = titleKey(m.title).replace(
        / (trilogy|series|saga|collection|chronicles|quartet)$/,
        ''
      )
      return base === titleKey(m.title) || !titles.has(base)
    })
    .slice(0, 6)
}

// Searches already answered this visit, so backspacing or retyping is instant.
const searchCache = new Map<string, BookMatch[]>()

/**
 * Books matching what someone typed, best guess first, for them to choose
 * from. Open Library's own ranking happily puts a book that merely mentions
 * the word above one that is called it (searching "Rejection" used to return
 * a self-help book first), so results are re-ranked by how well the *title*
 * matches.
 *
 * Two searches run at once. The title-only one, ordered by how many readers
 * have shelved each book, is quick and surfaces the famous book among
 * namesakes; its results are passed to `onEarly` as soon as they arrive. The
 * general one finds books by any wording (and by author) but can take a few
 * seconds on common words; the final answer combines both.
 */
export async function searchBooks(
  query: string,
  signal?: AbortSignal,
  onEarly?: (matches: BookMatch[]) => void
): Promise<BookMatch[]> {
  const cacheKey = words(query).join(' ')
  if (!cacheKey) return []
  const cached = searchCache.get(cacheKey)
  if (cached) return cached

  const encoded = encodeURIComponent(query.trim())
  const fetchDocs = async (params: string): Promise<SearchDoc[]> => {
    const res = await fetch(`https://openlibrary.org/search.json?${params}`, { signal })
    if (!res.ok) throw new Error('Search failed')
    const data: { docs?: SearchDoc[] } = await res.json()
    return data.docs ?? []
  }

  let generalDone = false
  const popularSearch = fetchDocs(
    `title=${encoded}&sort=readinglog&limit=12&lang=en&fields=${LEAN_FIELDS},${EDITION_FIELDS}`
  ).then(
    (docs) => {
      if (!generalDone && !signal?.aborted && docs.length > 0) onEarly?.(rankMatches(query, docs))
      return docs
    },
    (error) => {
      if (signal?.aborted) throw error
      return null
    }
  )
  const generalSearch = fetchDocs(
    `q=${encoded}&limit=15&lang=en&fields=${LEAN_FIELDS},${EDITION_FIELDS}`
  ).then(
    (docs) => {
      generalDone = true
      return docs
    },
    (error) => {
      if (signal?.aborted) throw error
      return null
    }
  )
  // Two more angles, which only ever add results: the words as an author's
  // name, and the title with a space taken out ("green lights" finds
  // "Greenlights").
  const tokens = words(query)
  const joins =
    tokens.length >= 2 && tokens.length <= 4
      ? tokens
          .slice(0, -1)
          .map((_, i) =>
            [...tokens.slice(0, i), tokens[i] + tokens[i + 1], ...tokens.slice(i + 2)].join(' ')
          )
      : []
  const extraSearches = Promise.all(
    [
      tokens.length >= 2
        ? fetchDocs(
            `author=${encoded}&sort=readinglog&limit=8&lang=en&fields=${LEAN_FIELDS},${EDITION_FIELDS}`
          )
        : Promise.resolve([]),
      ...joins.map((joined) =>
        fetchDocs(
          `q=${encodeURIComponent(joined)}&limit=6&lang=en&fields=${LEAN_FIELDS},${EDITION_FIELDS}`
        )
      ),
    ].map((search) => search.catch(() => [] as SearchDoc[]))
  )
  const [popular, general, extras] = await Promise.all([
    popularSearch,
    generalSearch,
    extraSearches,
  ])
  if (!popular && !general) throw new Error('Search failed')

  // Where both searches found a book, keep the title-search copy: it carries
  // the English edition's title.
  const docs = [
    ...(general ?? []).map((g) => popular?.find((p) => p.key === g.key) ?? g),
    ...(popular ?? []).filter((p) => !general?.some((g) => g.key === p.key)),
  ]
  for (const doc of extras.flat()) {
    if (!docs.some((d) => d.key === doc.key)) docs.push(doc)
  }
  const matches = rankMatches(query, docs)
  // Only a complete answer is worth remembering.
  if (popular && general) searchCache.set(cacheKey, matches)
  return matches
}

/**
 * The book in our own catalogue search that an imported one (a Goodreads
 * title and author) most likely is, so imported books are named and pictured
 * the same way as ones picked from the search: "The Hobbit", not "The Hobbit,
 * or There and Back Again". Null when nothing fits both the title and the
 * author; the caller then keeps what the import said.
 */
export async function matchImportedBook(
  title: string,
  author: string | null
): Promise<BookMatch | null> {
  // The name people call it by: no subtitle, series note or "..., or ...".
  const main = title.replace(/\s*([:(\[—–]|,? or,? ).*$/i, '').trim() || title
  const surname = nameTokens(author ?? '').pop() ?? ''
  const fetchDocs = async (params: string): Promise<SearchDoc[]> => {
    const res = await fetch(
      `https://openlibrary.org/search.json?${params}&limit=8&lang=en&fields=${LEAN_FIELDS},${EDITION_FIELDS}`,
      { signal: AbortSignal.timeout(12000) }
    )
    if (!res.ok) return []
    const data: { docs?: SearchDoc[] } = await res.json()
    return data.docs ?? []
  }
  const pick = (docs: SearchDoc[]) =>
    rankMatches(main, docs).find((match) => {
      const got = titleKey(match.title)
      const wanted = titleKey(main)
      const runTogether = got.replace(/ /g, '') === wanted.replace(/ /g, '')
      if (
        !got ||
        !(
          runTogether ||
          got === wanted ||
          got.startsWith(`${wanted} `) ||
          wanted.startsWith(`${got} `)
        )
      )
        return false
      // A namesake by someone else is a different book.
      return !surname || !match.author || sameAuthor(author, match.authorNames ?? [match.author])
    }) ?? null

  const t = encodeURIComponent(main)
  const a = surname ? `&author=${encodeURIComponent(surname)}` : ''
  const byTitle = await fetchDocs(`title=${t}${a}&sort=readinglog`).catch(() => [])
  const found = pick(byTitle)
  if (found) return found

  // Translated books are filed under their original title and author
  // (海辺のカフカ, 村上春樹), where the title search can't see them; the general
  // search finds them by their English edition. A title typed with a space
  // the book doesn't have ("Green Lights") is tried run together.
  const tokens = words(main)
  const joined =
    tokens.length >= 2 && tokens.length <= 4
      ? tokens
          .slice(0, -1)
          .map((_, i) =>
            [...tokens.slice(0, i), tokens[i] + tokens[i + 1], ...tokens.slice(i + 2)].join(' ')
          )
      : []
  const wider = await Promise.all(
    [
      fetchDocs(`q=${encodeURIComponent(main)}`),
      fetchDocs(`q=${encodeURIComponent(`${main} ${surname}`.trim())}`),
      ...joined.map((title) => fetchDocs(`title=${encodeURIComponent(title)}${a}&sort=readinglog`)),
    ].map((search) => search.catch(() => [] as SearchDoc[]))
  )
  return pick(wider.flat())
}

/** Every subject Open Library has for a work, across its editions. */
async function getSubjects(workKey: string): Promise<string[]> {
  const res = await fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(`key:${workKey}`)}&limit=1&fields=subject`
  )
  if (!res.ok) return []
  const data: { docs?: { subject?: string[] }[] } = await res.json()
  return data.docs?.[0]?.subject ?? []
}

/** Fills in everything else about a book someone picked from the search. */
export async function bookDetails(match: BookMatch): Promise<BookLookupResult> {
  const catalogueCover = match.coverId
    ? `https://covers.openlibrary.org/b/id/${match.coverId}-L.jpg`
    : null
  const [editions, openLibrarySynopsis, subjects, coverUrl, apple] = await Promise.all([
    getEditions(match.key).catch(() => []),
    getSynopsis(match.key).catch(() => null),
    getSubjects(match.key).catch(() => []),
    // Prefer a sharp, current-edition cover from Apple Books; fall back to
    // the large Open Library image.
    bestCover(match.title, match.author, catalogueCover).catch(() => catalogueCover),
    // Without Apple's genres, the genre is worked out from the subjects alone.
    getAppleBook(match.title, match.author).catch(() => ({ genres: [], description: null })),
  ])
  const { goodreadsId, amazonAsin } = getEditionLinks(editions)

  return {
    title: match.title,
    author: match.author,
    // Open Library's own figure, or failing that one worked out from the
    // editions it lists (some only give the length as text).
    pageCount: match.pageCount ?? medianPages(editions),
    genre: chooseGenre({
      appleGenres: apple.genres,
      subjects,
      firstPublishYear: match.year,
    }),
    coverUrl,
    openLibraryId: match.key,
    // The publisher's blurb from Apple Books reads better than Open Library's
    // notes, unless it's only a line or two.
    synopsis: chooseSynopsis([apple.description, openLibrarySynopsis]),
    goodreadsId,
    amazonAsin,
    publishYear: match.year,
  }
}
