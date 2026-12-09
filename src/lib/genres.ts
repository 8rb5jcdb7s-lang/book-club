// Working out one tidy genre for a book from the messy labels the catalogues
// give. Kept free of imports so it can be tested on its own.
//
// Two sources are combined:
//  - Apple Books lists a few curated genres per book ("Literary Fiction",
//    "Sci-Fi & Fantasy"). Reliable, so they count for a lot.
//  - Open Library has dozens of reader-added subjects per book, roughly in
//    order of relevance and full of noise ("Mystery" on "Heart of Darkness").
//    Each one that matches adds a little, earlier ones more.
// The genre with the most support wins; broad ones ("Fiction") only win when
// nothing more specific turns up. Two extra rules of thumb: a novel first
// published long ago is a classic, and a nonfiction book can't be sci-fi no
// matter what a stray tag says.

type Rule = { genre: string; pattern: RegExp; weight?: number }

// Order matters only for ties: earlier rules win.
const RULES: Rule[] = [
  { genre: 'Science Fiction', pattern: /\b(science fiction|sci[- ]?fi|space opera|cyberpunk|dystopia[ns]?|time travel|aliens?|extraterrestrial|post[- ]?apocalyptic)\b/ },
  { genre: 'Fantasy', pattern: /\b(fantasy|fantasies|magic|wizards?|dragons?|fairy tales?|litrpg|mythology)\b/ },
  { genre: 'Horror', pattern: /\b(horror|ghost stories|vampires?|supernatural|gothic)\b/ },
  { genre: 'Mystery & Crime', pattern: /\b(mystery|mysteries|detective|detectives|crime fiction|noir|whodunit|murder)\b/ },
  { genre: 'Thriller', pattern: /\b(thrillers?|suspense|espionage|spy stories|spies)\b/ },
  { genre: 'Romance', pattern: /\b(romance|love stories)\b/ },
  { genre: 'Historical Fiction', pattern: /\b(historical fiction|historical novel|fiction,? historical|historical)\b(?!.*\bnonfiction\b)/ },
  { genre: 'Western', pattern: /\b(westerns?|cowboys?|frontier and pioneer life)\b/ },
  { genre: 'Humor', pattern: /\b(humou?r|humorous|satire|comedy|comic novel)\b/ },
  { genre: 'Graphic Novel', pattern: /\b(graphic novels?|comics|manga)\b/ },
  { genre: 'Short Stories', pattern: /\b(short stories|short story)\b/ },
  { genre: 'Poetry', pattern: /\b(poetry|poems)\b/ },
  { genre: 'Young Adult', pattern: /\b(young adult|juvenile fiction|teen)\b/, weight: 0.6 },
  { genre: 'True Crime', pattern: /\b(true crime|criminals|organized crime|serial murder)/ },
  { genre: 'Memoir & Biography', pattern: /\b(memoirs?|biograph(y|ies|ical)|autobiograph(y|ies|ical)|personal narratives|diaries)\b/ },
  { genre: 'Business & Economics', pattern: /\b(business|economics?|economic|finance|financial|monetary|banks and banking|investing|management|entrepreneurs?)\b/ },
  { genre: 'Politics & Society', pattern: /\b(politics|political|government|social science|sociology|current events|journalism|social conditions)\b/ },
  { genre: 'Science & Technology', pattern: /\b((?<!political |social |library )science|nature|biology|physics|astronomy|mathematics|medicine|neurology|evolution|ecology|neuroscience|technology|engineering|computers?|artificial intelligence|animals)\b(?! fiction| fantasy)/ },
  { genre: 'Psychology', pattern: /\b(psychology|psychological aspects|mental health)\b/, weight: 0.8 },
  { genre: 'Philosophy', pattern: /\b(philosophy|ethics|stoic)/ },
  { genre: 'Religion & Spirituality', pattern: /\b(religion|spirituality|theology|buddhism|christianity)\b/, weight: 0.8 },
  { genre: 'Self-Help', pattern: /\b(self[- ]help|self[- ]improvement|personal growth|success)\b/ },
  { genre: 'Travel & Adventure', pattern: /\b(travel|adventure|adventures|voyages|exploration|mountaineering|survival)\b/, weight: 0.7 },
  { genre: 'History', pattern: /\b(history|world war|civil war)\b(?!.*\bfiction\b)/, weight: 0.8 },
  { genre: 'Classics', pattern: /\b(classics?|classic literature)\b/, weight: 0.9 },
  { genre: 'Literary Fiction', pattern: /\b(literary fiction|literary|contemporary fiction|fiction,? general|domestic fiction|psychological fiction|family life|coming of age|bildungsroman)\b/, weight: 0.7 },
]

/** The genres a book can be filed under, A–Z, for suggesting in forms. */
export const GENRES = [...new Set([...RULES.map((r) => r.genre), 'Nonfiction'])].sort()

// Used only when nothing above matched.
const BROAD: Rule[] = [
  { genre: 'Nonfiction', pattern: /\b(non[- ]?fiction|essays)\b/ },
  { genre: 'Literary Fiction', pattern: /\b(fiction|novels?|literature)\b/ },
]

function normalize(label: string): string {
  return label
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9,' -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Every specific genre a label points at. */
function genresIn(label: string): Rule[] {
  const text = normalize(label)
  return RULES.filter((rule) => rule.pattern.test(text))
}

// Labels that say nothing about the book itself.
const NOISE = /^(books|ebooks|fiction and literature|large type books|open library|accessible book|protected daisy|in library|reading level|new york times|award:|series:|form:|translations)/

// Novels first published before this are filed under Classics.
const CLASSIC_BEFORE = 1930

const FICTION_GENRES = ['Science Fiction', 'Fantasy', 'Horror', 'Mystery & Crime', 'Thriller', 'Romance', 'Historical Fiction', 'Western', 'Short Stories', 'Literary Fiction', 'Classics', 'Young Adult']
const NONFICTION_GENRES = ['History', 'Politics & Society', 'Psychology', 'Philosophy', 'Science & Technology', 'Business & Economics', 'Religion & Spirituality', 'Travel & Adventure', 'True Crime', 'Memoir & Biography', 'Self-Help']

export function chooseGenre(sources: {
  /** Apple Books' genres for the book, most specific first. */
  appleGenres?: string[]
  /** Open Library's subjects, most relevant first. */
  subjects?: string[]
  /** The year the book first came out. */
  firstPublishYear?: number | null
}): string | null {
  const apple = (sources.appleGenres ?? []).filter((g) => !NOISE.test(normalize(g)))
  const rawSubjects = (sources.subjects ?? []).map(normalize)
  const subjects = rawSubjects.filter((s) => !NOISE.test(s) && !s.startsWith('nyt')).slice(0, 40)

  // Apple: a genre scores by the best position it appears in, so a book
  // listed under six flavours of fantasy isn't "more fantasy" than its
  // first-listed genre.
  const appleScores = new Map<string, number>()
  apple.forEach((label, i) => {
    const amount = i === 0 ? 8 : i === 1 ? 4 : 2
    for (const rule of genresIn(label)) {
      const score = amount * (rule.weight ?? 1)
      if (score > (appleScores.get(rule.genre) ?? 0)) appleScores.set(rule.genre, score)
    }
  })

  // Open Library: every matching subject adds a little, earlier ones more,
  // and ones readers explicitly filed as a genre ("genre:litrpg") most.
  const subjectScores = new Map<string, number>()
  subjects.forEach((label, i) => {
    const filedAsGenre = label.startsWith('genre:')
    const position = filedAsGenre ? 3 : i < 5 ? 1.5 : i < 15 ? 1 : 0.5
    for (const rule of genresIn(label.replace(/^genre:/, ''))) {
      subjectScores.set(rule.genre, (subjectScores.get(rule.genre) ?? 0) + position * (rule.weight ?? 1))
    }
  })
  // The New York Times list a book appeared on is a dependable hint.
  const nyt = rawSubjects.filter((s) => s.startsWith('nyt')).join(' ')
  if (/business/.test(nyt)) subjectScores.set('Business & Economics', (subjectScores.get('Business & Economics') ?? 0) + 3)
  if (/science/.test(nyt)) subjectScores.set('Science & Technology', (subjectScores.get('Science & Technology') ?? 0) + 3)

  // With Apple's curated genres to go on, reader tags can tip the balance
  // but not overrule them.
  const subjectCap = appleScores.size > 0 ? 4 : Infinity
  const scores = new Map<string, number>(appleScores)
  for (const [genre, score] of subjectScores) {
    scores.set(genre, (scores.get(genre) ?? 0) + Math.min(score, subjectCap))
  }

  // Fiction or nonfiction? Apple says so outright; whichever it lists first
  // counts. Failing that, go by the reader tags.
  const appleLabels = (sources.appleGenres ?? []).map(normalize)
  const firstIndex = (pattern: RegExp) => {
    const i = appleLabels.findIndex((label) => pattern.test(label))
    return i === -1 ? Infinity : i
  }
  const appleFiction = firstIndex(/(?<!non[- ]?)\bfiction\b|sci-fi|fantasy|mysteries|short stories|classics/)
  const appleNonfiction = firstIndex(/\bnon[- ]?fiction\b|biograph|memoir|history|science(?! fiction)|business|politic|self-improvement|true crime|computers|engineering/)
  const all = [...appleLabels, ...subjects].join(' | ')
  const isNonfiction =
    appleNonfiction < appleFiction ||
    (appleFiction === Infinity &&
      (/non[- ]?fiction|business|science/.test(nyt) ||
        (!/\bfiction\b|\bnovel|stories/.test(all) && NONFICTION_GENRES.some((g) => scores.has(g)))))
  const isFiction = !isNonfiction && /\bfiction\b|\bnovel|stories|fantasy/.test(all)

  // Tags from the wrong side of the aisle are about the subject matter, not
  // the kind of book: "History" on a novel is its setting.
  for (const genre of isNonfiction ? FICTION_GENRES : isFiction ? NONFICTION_GENRES : []) {
    if (scores.has(genre)) scores.set(genre, scores.get(genre)! * 0.2)
  }
  if (isFiction && sources.firstPublishYear && sources.firstPublishYear < CLASSIC_BEFORE) {
    scores.set('Classics', (scores.get('Classics') ?? 0) + 10)
  }

  let best: string | null = null
  let bestScore = 0
  for (const rule of RULES) {
    const score = scores.get(rule.genre) ?? 0
    if (score > bestScore) {
      best = rule.genre
      bestScore = score
    }
  }
  if (best) return best

  if (isNonfiction) return 'Nonfiction'
  for (const rule of BROAD) {
    if (rule.pattern.test(all)) return rule.genre
  }
  return null
}
