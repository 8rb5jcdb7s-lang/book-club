// Quick checks of the rules that are easy to break without noticing.
// Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isAdmin } from '../src/lib/admin.ts'
import { deepStats, sharedShelf } from '../src/lib/personalInsights.ts'
import type { PersonalBook } from '../src/lib/personals.ts'
import { excerpt, resolveFavorites } from '../src/lib/favorites.ts'
import { reminderDue } from '../src/lib/reminders.ts'
import { sizedCoverUrl } from '../src/lib/covers.ts'
import { DEFAULT_MUTED, isPushKind, mutedKinds } from '../src/lib/pushKinds.ts'
import { singleEmoji } from '../src/lib/reactions.ts'

test('deadline reminders fire a week before, a day before and on the day', () => {
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-01-25'), {
    kind: 'week_left',
    daysLeft: 7,
  })
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-01-31'), {
    kind: 'day_left',
    daysLeft: 1,
  })
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-02-01'), {
    kind: 'due_today',
    daysLeft: 0,
  })
})

test('no reminders mid-way, after the date, or without a date', () => {
  assert.equal(reminderDue('2026-01-01', '2026-02-01', '2026-01-10'), null)
  assert.equal(reminderDue('2026-01-01', '2026-02-01', '2026-02-02'), null)
  assert.equal(reminderDue('2026-01-01', null, '2026-01-10'), null)
})

test('the week reminder is skipped on short reads', () => {
  assert.equal(reminderDue('2026-01-01', '2026-01-10', '2026-01-03'), null)
})

test('Apple covers are resized and converted; others are left alone', () => {
  const apple =
    'https://is1-ssl.mzstatic.com/image/thumb/Publication116/v4/aa/bb/cover.jpg/600x600bb.jpg'
  assert.equal(
    sizedCoverUrl(apple, 'md'),
    'https://is1-ssl.mzstatic.com/image/thumb/Publication116/v4/aa/bb/cover.jpg/400x400bb.webp'
  )
  assert.match(sizedCoverUrl(apple, 'lg'), /\/800x800bb\.webp$/)
  const other = 'https://m.media-amazon.com/images/I/abc.jpg'
  assert.equal(sizedCoverUrl(other, 'md'), other)
  assert.equal(
    sizedCoverUrl('https://covers.openlibrary.org/b/id/123-M.jpg', 'sm'),
    'https://covers.openlibrary.org/b/id/123-L.jpg'
  )
})

test('replies and reactions start muted until a member chooses', () => {
  assert.deepEqual(mutedKinds(undefined), DEFAULT_MUTED)
  assert.deepEqual(mutedKinds([]), [])
  assert.ok(DEFAULT_MUTED.includes('replies'))
  assert.ok(isPushKind('book') && !isPushKind('ratings'))
})

test('only a single emoji counts as a reaction', () => {
  assert.equal(singleEmoji('🔥'), '🔥')
  assert.equal(singleEmoji('hello'), null)
})

test('a book the club has not read lights up its own tab', async () => {
  const { tabFor } = await import('../src/lib/navTab.ts')
  const tabs = { queued: '/want-to-read', reading: '/' }
  assert.equal(tabFor('/books/queued', tabs), '/want-to-read')
  assert.equal(tabFor('/books/queued/edit', tabs), '/want-to-read')
  assert.equal(tabFor('/books/reading', tabs), '/')
  assert.equal(tabFor('/books/finished', tabs), '/books')
  assert.equal(tabFor('/books', tabs), '/books')
  assert.equal(tabFor('/', tabs), '/')
  assert.equal(tabFor('/profile', tabs), null)
  assert.equal(tabFor('/club', tabs), '/club')
  assert.equal(tabFor('/members/abc', tabs), '/club')
  assert.equal(tabFor('/personals/abc', tabs), '/club')
})

test('page count falls back to the editions, reading text like "320 p."', async () => {
  const { medianPages } = await import('../src/lib/pageCount.ts')
  assert.equal(medianPages([{ pagination: '320' }, {}, { pagination: 'xii, 320 p.' }]), 320)
  assert.equal(
    medianPages([{ number_of_pages: 300 }, { number_of_pages: 320 }, { pagination: '900' }]),
    320
  )
  assert.equal(medianPages([{}, { pagination: 'unpaged' }]), null)
})

test('emoji search matches by word, best first', async () => {
  const { searchEmojis } = await import('../src/lib/emojiSearch.ts')
  const data = {
    '😀': ['grinning_face', 'smile', 'happy'],
    '❤️': ['red_heart', 'love'],
    '💔': ['broken_heart', 'sad'],
    '📚': ['books', 'library', 'book'],
    '💙': ['blue_heart', 'love'],
  }
  assert.deepEqual(searchEmojis(data, 'heart'), ['❤️', '💔', '💙'])
  assert.deepEqual(searchEmojis(data, 'broken heart'), ['💔'])
  assert.deepEqual(searchEmojis(data, 'boo'), ['📚'])
  assert.deepEqual(searchEmojis(data, 'zzz'), [])
  assert.deepEqual(searchEmojis(data, '  '), [])
})

test('a Goodreads export is read, skipping the to-read shelf', async () => {
  const { readGoodreadsExport } = await import('../src/lib/goodreadsCsv.ts')
  const csv = [
    'Book Id,Title,Author,ISBN,ISBN13,My Rating,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Exclusive Shelf,My Review',
    '1,"Dune (Dune, #1)",Frank Herbert,"=""0441172717""","=""9780441172719""",5,604,2006,1965,2024/05/31,2024/04/01,read,"Loved it, ""truly"".<br/>Twice."',
    '2,Some Wishlist Book,Nobody,,,0,,,,,2024/01/01,to-read,',
    '3,Middlemarch,George Eliot,,,0,,,1871,,2025/02/03,currently-reading,',
  ].join('\r\n')
  const { books, skipped, error } = readGoodreadsExport(csv)
  assert.equal(error, null)
  assert.equal(skipped, 1)
  assert.equal(books.length, 2)
  assert.deepEqual(
    { ...books[0] },
    {
      goodreads_book_id: '1',
      title: 'Dune',
      author: 'Frank Herbert',
      isbn: '9780441172719',
      page_count: 604,
      publish_year: 1965,
      status: 'read',
      rating: 5,
      date_finished: '2024-05-31',
      date_added: '2024-04-01',
      review: 'Loved it, "truly".\nTwice.',
    }
  )
  assert.equal(books[1].status, 'reading')
  assert.equal(books[1].rating, null)
  assert.ok(readGoodreadsExport('a,b\n1,2').error)
})

test('personals: reading first, then newest finished, undated last', async () => {
  const { sortPersonals } = await import('../src/lib/personals.ts')
  const book = (
    title: string,
    status: 'read' | 'reading',
    date: string | null,
    rating: number | null
  ) =>
    ({
      title,
      status,
      date_finished: date,
      rating,
      author: null,
      created_at: '2026-12-01T00:00:00Z',
    }) as never
  const books = [
    book('Undated', 'read', null, 5),
    book('Old', 'read', '2020-01-01', 2),
    book('New', 'read', '2026-05-01', 4),
    book('Now', 'reading', null, null),
  ]
  const titles = (sort?: 'recent' | 'rating') =>
    sortPersonals(books, sort).map((b: { title: string }) => b.title)
  assert.deepEqual(titles(), ['Now', 'New', 'Old', 'Undated'])
  assert.deepEqual(titles('rating'), ['Undated', 'New', 'Old', 'Now'])
})

test('personals: the club reading is left out, an earlier read stays', async () => {
  const { isClubRead } = await import('../src/lib/personals.ts')
  const club = [
    {
      title: 'A Fire upon the Deep',
      author: 'Vernor Vinge',
      status: 'finished',
      date_started: '2026-09-09',
      created_at: '2026-09-01T00:00:00Z',
    },
  ]
  const mine = {
    title: 'A Fire Upon the Deep (Zones of Thought, #1)',
    author: 'Vernor Vinge',
    status: 'read',
  }
  assert.equal(isClubRead({ ...mine, date: '2026-09-17' }, club), true)
  assert.equal(isClubRead({ ...mine, date: '2019-03-02' }, club), false)
  assert.equal(isClubRead({ ...mine, date: null }, club), false)
  assert.equal(isClubRead({ ...mine, author: 'Someone Else', date: '2026-09-17' }, club), false)
})

test('goodreads titles are shortened to the name the book goes by', async () => {
  const { commonTitle } = await import('../src/lib/goodreadsCsv.ts')
  const cases: [string, string][] = [
    ['The Hobbit, or There and Back Again', 'The Hobbit'],
    ['Blood Meridian, or, the Evening Redness in the West', 'Blood Meridian'],
    ['Dune (Dune, #1)', 'Dune'],
    ['Sapiens: A Brief History of Humankind', 'Sapiens'],
    ['My Struggle: Book Two', 'My Struggle: Book Two'],
    ['Chronicles, Volume One', 'Chronicles, Volume One'],
    [
      'The Laws of Medicine: Field Notes from an Uncertain Science (TED Books)',
      'The Laws of Medicine',
    ],
    [
      '"Surely You\'re Joking, Mr. Feynman!": Adventures of a Curious Character',
      '"Surely You\'re Joking, Mr. Feynman!"',
    ],
    ['Girl, Interrupted', 'Girl, Interrupted'],
    ['1984', '1984'],
    ['Life or Death', 'Life or Death'],
  ]
  for (const [full, short] of cases) assert.equal(commonTitle(full), short)
})

test('personal stats come from the books, not from when they were logged', async () => {
  const { personalStats } = await import('../src/lib/personals.ts')
  const book = (i: number, extra: object) => ({
    id: String(i),
    user_id: 'u',
    title: `Book ${i}`,
    author: i < 4 ? 'Stephen  King' : `Author ${i}`,
    cover_url: null,
    page_count: 600,
    publish_year: 1990 + i,
    status: 'read' as const,
    rating: 5,
    date_started: null,
    date_finished: null,
    note: null,
    source: 'goodreads' as const,
    created_at: '2024-04-01T00:00:00Z',
    ...extra,
  })
  const stats = personalStats(
    [0, 1, 2, 3, 4, 5].map((i) => book(i, {})).concat(book(9, { status: 'reading' }))
  )
  assert.equal(stats.count, 6)
  assert.equal(stats.pages, 3600)
  assert.equal(stats.averagePages, 600)
  assert.deepEqual(stats.ratingCounts, [0, 0, 0, 0, 6])
  assert.equal(stats.authors[0].name, 'Stephen King')
  assert.equal(stats.authors[0].books.length, 4)
  assert.equal(stats.ratingBooks[4].length, 6)
  const names = stats.traits.map((t: { name: string }) => t.name)
  assert.ok(
    names.includes('Doorstop hauler') &&
      names.includes('Easy to please') &&
      names.includes('Completionist')
  )
})

test('author names match across script, accents, order, initials and suffixes', async () => {
  const { sameAuthor, displayAuthor, nameTokens } = await import('../src/lib/names.ts')
  assert.ok(sameAuthor('Haruki Murakami', ['村上春樹', 'MURAKAMI Haruki', 'Murakami Haruki']))
  assert.ok(sameAuthor('Jo Nesbø', ['Jo Nesbo']))
  assert.ok(sameAuthor('Peter Høeg', ['Peter Hoeg']))
  assert.ok(sameAuthor('Karl Ove Knausgård', ['Karl Ove Knausgaard']))
  assert.ok(sameAuthor('Kurt Vonnegut Jr.', ['Kurt Vonnegut']))
  assert.ok(sameAuthor('Liu Cixin', ['Cixin Liu']))
  assert.ok(sameAuthor('J.R.R. Tolkien', ['John Ronald Reuel Tolkien']))
  assert.ok(sameAuthor('Fyodor Dostoevsky', ['Fyodor Dostoyevsky']))
  assert.ok(sameAuthor('John le Carré', ['John Le Carre']))
  assert.ok(!sameAuthor('Stephen King', ['Stephen Hawking']))
  assert.ok(!sameAuthor('Haruki Murakami', ['村上春樹']))
  assert.ok(!sameAuthor('Haruki Murakami', ['Ryu Murakami']))
  assert.deepEqual(nameTokens('Kurt Vonnegut, Jr.'), ['kurt', 'vonnegut'])
  assert.equal(
    displayAuthor(
      ['村上春樹'],
      [
        'Haruki MURAKAMI',
        'Haruki Murakami',
        'Murakami Haruki',
        'MURAKAMI HARUKI',
        'Murakami Haruki Kenkyūkai',
        'Kharuki Murakami',
      ]
    ),
    'Haruki Murakami'
  )
  assert.equal(displayAuthor(['Jo Nesbø'], ['Jo Nesbo']), 'Jo Nesbø')
  assert.equal(
    displayAuthor(['刘慈欣'], ['Cixin Liu', 'Cixin Liu; Liu Cixin', 'Liu Cixin']),
    'Cixin Liu'
  )
})

test('titles and authors are tidied to one house style', async () => {
  const { tidyTitle, tidyAuthor } = await import('../src/lib/tidy.ts')
  const titles: [string, string][] = [
    ['the sirens of titan', 'The Sirens of Titan'],
    ['THE SIRENS OF TITAN', 'The Sirens of Titan'],
    ['The Song Of Achilles', 'The Song of Achilles'],
    ['A wild sheep chase', 'A Wild Sheep Chase'],
    ['The  high window', 'The High Window'],
    ['The Wind-up Bird Chronicle', 'The Wind-Up Bird Chronicle'],
    ['Empire of AI', 'Empire of AI'],
    ['Killers of the Flower Moon', 'Killers of the Flower Moon'],
    ["'Salem's lot", '’Salem’s Lot'],
    ["All the Shah's Men", 'All the Shah’s Men'],
    ['My Struggle: Book Two', 'My Struggle: Book Two'],
    ['Intermezzo', 'Intermezzo'],
    ['in cold blood', 'In Cold Blood'],
    ['Girl, interrupted', 'Girl, Interrupted'],
    ['What I Talk About When I Talk About Running', 'What I Talk About When I Talk About Running'],
    ['1984', '1984'],
    ['The Spy Who Came In from the Cold', 'The Spy Who Came In from the Cold'],
    ['The fish that ate the whale', 'The Fish That Ate the Whale'],
    ['A man called ove', 'A Man Called Ove'],
  ]
  for (const [raw, want] of titles) assert.equal(tidyTitle(raw), want)
  const authors: [string, string][] = [
    ['Stephen  King', 'Stephen King'],
    ['mikhail bulgakov', 'Mikhail Bulgakov'],
    ['J. R. R. Tolkien', 'J.R.R. Tolkien'],
    ['J.R.R. Tolkien', 'J.R.R. Tolkien'],
    ['James S. A. Corey', 'James S.A. Corey'],
    ['George R. R. Martin', 'George R.R. Martin'],
    ['Kurt Vonnegut, Jr.', 'Kurt Vonnegut Jr.'],
    ['Kurt Vonnegut Jr', 'Kurt Vonnegut Jr.'],
    ['John le Carré', 'John le Carré'],
    ['Matthew McConaughey', 'Matthew McConaughey'],
    ['HARUKI MURAKAMI', 'Haruki Murakami'],
    ['Benjamín Labatut ', 'Benjamín Labatut'],
    ['Philip K. Dick', 'Philip K. Dick'],
    ['Ursula K. Le Guin', 'Ursula K. Le Guin'],
    ['Malcolm X', 'Malcolm X'],
  ]
  for (const [raw, want] of authors) assert.equal(tidyAuthor(raw), want)
})

test('the same book is recognised across editions and titles', async () => {
  const { sameBook } = await import('../src/lib/personals.ts')
  const mine = {
    title: "Smilla's Sense of Snow",
    author: 'Peter Høeg',
    open_library_id: '/works/OL258333W',
  }
  // Same work under its UK title.
  assert.ok(
    sameBook(mine, {
      title: "Miss Smilla's Feeling for Snow",
      author: 'Peter Hoeg',
      open_library_id: '/works/OL258333W',
    })
  )
  // A duplicate catalogue record, or no id at all: title and author decide.
  assert.ok(
    sameBook(mine, {
      title: 'Smilla’s Sense of Snow: A Novel',
      author: 'Peter Hoeg',
      open_library_id: '/works/OL27435400W',
    })
  )
  assert.ok(sameBook(mine, { title: "Smilla's sense of snow", author: null }))
  assert.ok(!sameBook(mine, { title: "Smilla's Sense of Snow", author: 'Karin Trolle' }))
  assert.ok(
    !sameBook(
      { title: 'Intermezzo', author: 'Sally Rooney' },
      { title: 'Normal People', author: 'Sally Rooney' }
    )
  )
})

test("a classic's cover comes from a publisher's edition, not a free reprint", async () => {
  const { rankAppleCovers } = await import('../src/lib/covers.ts')
  const art = (name: string) => `https://is1-ssl.mzstatic.com/image/thumb/${name}/100x100bb.jpg`
  const edition = (
    name: string,
    price: number,
    userRatingCount: number,
    trackName = 'Martin Eden'
  ) => ({
    trackName,
    artistName: 'Jack London',
    artworkUrl100: art(name),
    price,
    userRatingCount,
  })

  // Out of copyright: the much-rated free copy has a plain-text cover.
  const classic = rankAppleCovers(
    [edition('free', 0, 136), edition('cheap', 0.99, 0), edition('penguin', 6.99, 40)],
    'Martin Eden',
    'Jack London'
  )
  assert.match(classic[0].url, /penguin/)
  assert.equal(classic[0].sure, true)

  // Nothing but reprints: nothing is sure, so the catalogue's cover is used.
  const reprints = rankAppleCovers(
    [edition('free', 0, 136), edition('cheap', 0.99, 0)],
    'Martin Eden',
    'Jack London'
  )
  assert.equal(
    reprints.some((c) => c.sure),
    false
  )

  // In copyright: the edition most readers rated, "&" and "and" alike.
  const modern = rankAppleCovers(
    [
      {
        ...edition('german', 15.99, 0, 'Jonathan Strange & Mr. Norrell'),
        artistName: 'Susanna Clarke',
      },
      {
        ...edition('english', 18.99, 259, 'Jonathan Strange and Mr Norrell'),
        artistName: 'Susanna Clarke',
      },
    ],
    'Jonathan Strange & Mr Norrell',
    'Susanna Clarke'
  )
  assert.match(modern[0].url, /english/)
  assert.equal(modern[0].sure, true)
})

test('a colon left dangling by a cut subtitle is dropped', async () => {
  const { tidyTitle } = await import('../src/lib/tidy.ts')
  assert.equal(tidyTitle('The Martian:'), 'The Martian')
  assert.equal(tidyTitle('Empire of Pain -'), 'Empire of Pain')
  assert.equal(tidyTitle('Who Is Maud Dixon?'), 'Who Is Maud Dixon?')
})

test('a newer member is not asked about books from before they joined', async () => {
  const { clubStart, wasMemberFor } = await import('../src/lib/membership.ts')
  const start = clubStart([
    { created_at: '2026-06-10T10:00:00Z' },
    { created_at: '2026-06-12T10:00:00Z' },
    { created_at: '2026-12-11T10:00:00Z' },
  ])
  assert.equal(start, '2026-06-10T10:00:00Z')
  // Founders answer for everything, including books added after the fact.
  assert.equal(wasMemberFor('2026-06-12T10:00:00Z', start, '2026-02-08'), true)
  // Someone who joined in December: only what finished since.
  assert.equal(wasMemberFor('2026-12-11T10:00:00Z', start, '2026-12-08'), false)
  assert.equal(wasMemberFor('2026-12-11T10:00:00Z', start, '2027-01-20'), true)
  assert.equal(wasMemberFor(null, start, '2026-02-08'), true)
})

test('someone trying the club out is left out of the picking order', async () => {
  const { pickQueue } = await import('../src/lib/picks.ts')
  const member = (id: string, extra = {}) => ({
    id,
    display_name: id,
    avatar_url: null,
    created_at: '2026-06-10',
    ...extra,
  })
  const queue = pickQueue(
    [],
    [member('a'), member('guest', { in_pick_rotation: false }), member('b')],
    '2026-12-10'
  )
  assert.deepEqual(
    queue.map((q) => q.profile.id),
    ['a', 'b']
  )
})

test('a film or TV tie-in jacket is never the automatic choice', async () => {
  const { rankAppleCovers, isTieIn } = await import('../src/lib/covers.ts')
  const edition = (
    name: string,
    userRatingCount: number,
    description = '',
    trackName = 'Slow Horses'
  ) => ({
    trackName,
    artistName: 'Mick Herron',
    artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/${name}/100x100bb.jpg`,
    price: 9.99,
    userRatingCount,
    description,
  })
  assert.equal(isTieIn(edition('a', 1, 'Now an Apple TV+ series starring Gary Oldman.')), true)
  assert.equal(
    isTieIn(edition('a', 1, '<b>NOW A MAJOR MOTION PICTURE</b><br />A lone astronaut.')),
    true
  )
  assert.equal(isTieIn(edition('a', 1, '', 'Slow Horses (TV Tie-in)')), true)
  assert.equal(isTieIn(edition('a', 1, 'A band of failed spies. Now, a new case arrives.')), false)

  const ranked = rankAppleCovers(
    [
      edition('badge', 5000, 'Now an Apple TV+ series starring Gary Oldman.'),
      edition('plain', 12, 'A band of failed spies.'),
    ],
    'Slow Horses',
    'Mick Herron'
  )
  assert.match(ranked[0].url, /plain/)
  assert.equal(ranked.find((c) => /badge/.test(c.url))?.sure, false)
})

test('foreign editions and odd-shaped pictures are not the automatic cover', async () => {
  const { isForeignEdition, isCoverShaped, imageSize, rankAppleCovers } =
    await import('../src/lib/covers.ts')
  const art = (file: string) => ({
    artworkUrl100: `https://is1-ssl.mzstatic.com/image/thumb/Publication1/v4/aa/bb/cc/${file}/100x100bb.jpg`,
  })
  assert.equal(isForeignEdition(art('9783641265434.jpg')), true) // German
  assert.equal(isForeignEdition(art('9788852089893.jpg')), true) // Italian
  assert.equal(isForeignEdition(art('9780316248679.jpg')), false)
  assert.equal(isForeignEdition(art('9781400044832.d.jpg')), false)
  assert.equal(isForeignEdition(art('mzi.sxnwsgcc.jpg')), false)

  assert.equal(isCoverShaped(400, 600), true)
  assert.equal(isCoverShaped(375, 600), true)
  assert.equal(isCoverShaped(600, 600), false) // audiobook art
  assert.equal(isCoverShaped(335, 600), false) // too narrow
  assert.equal(isCoverShaped(464, 600), false)

  // A minimal JPEG: start marker, an APP0 segment, then a 600-high, 400-wide frame.
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x01,
    0x90, 0x03, 0x00, 0x00, 0x00,
  ])
  assert.deepEqual(imageSize(jpeg), { width: 400, height: 600 })

  const ranked = rankAppleCovers(
    [
      {
        ...art('9788852089893.jpg'),
        trackName: 'Good Omens',
        artistName: 'Terry Pratchett',
        price: 9.99,
        userRatingCount: 900,
      },
      {
        ...art('9780060853983.jpg'),
        trackName: 'Good Omens',
        artistName: 'Terry Pratchett',
        price: 9.99,
        userRatingCount: 40,
      },
    ],
    'Good Omens',
    'Terry Pratchett'
  )
  assert.match(ranked[0].url, /9780060853983/)
})

test('only the admin gets the members panel', () => {
  assert.equal(isAdmin('59856208-6994-4f6b-859d-7d9162f44248'), true)
  assert.equal(isAdmin('36354c70-874e-48ab-a70f-6981ac25b6d9'), false)
  assert.equal(isAdmin(null), false)
})

test('favorites keep their order, drop missing books, and shorten long notes', () => {
  const fav = (id: string, position: number, extra: object) => ({
    id,
    user_id: 'u',
    book_id: null,
    personal_book_id: null,
    note: null,
    position,
    created_at: '2026-01-01',
    ...extra,
  })
  const list = resolveFavorites(
    [
      fav('b', 1, { personal_book_id: 'p1', note: '  Loved it  ' }),
      fav('a', 0, { book_id: 'c1' }),
      fav('c', 2, { book_id: 'gone' }),
    ],
    [{ id: 'c1', title: 'Club', author: null, cover_url: null }],
    [{ id: 'p1', title: 'Mine', author: 'Me', cover_url: null }]
  )
  assert.deepEqual(
    list.map((f) => [f.title, f.href, f.note]),
    [
      ['Club', '/books/c1', null],
      ['Mine', '/personals/p1', 'Loved it'],
    ]
  )
  assert.equal(excerpt('short'), 'short')
  const long = excerpt('word '.repeat(100), 50)
  assert.ok(long.length <= 51 && long.endsWith('…') && !long.includes(' …'))
})

test('deeper personals stats: genres, authors to read more of, and shared shelves', () => {
  const book = (id: string, extra: object) =>
    ({
      id,
      user_id: 'me',
      title: `Book ${id}`,
      author: 'Someone',
      cover_url: null,
      page_count: 300,
      publish_year: 2000,
      status: 'read',
      rating: 4,
      date_started: null,
      date_finished: null,
      note: null,
      source: 'manual',
      created_at: '2026-01-01',
      genre: 'Fantasy',
      ...extra,
    }) as PersonalBook
  const mine = [
    book('1', { author: 'Ann Able', rating: 5, genre: 'History', date_finished: '2024-03-02' }),
    book('2', { author: 'Bob Baker', rating: 3, page_count: 800, date_finished: '2024-07-09' }),
    book('3', { author: 'Bob Baker', rating: 2, date_finished: '2025-01-20' }),
    book('4', { author: 'Bob Baker', rating: 4, status: 'reading' }),
  ]
  const deep = deepStats(mine)
  assert.deepEqual(
    deep.genres.map((g) => [g.label, g.count]),
    [
      ['Fantasy', 2],
      ['History', 1],
    ]
  )
  assert.deepEqual([deep.fiction, deep.nonfiction], [2, 1])
  assert.deepEqual(
    deep.readMoreOf.map((b) => b.id),
    ['1']
  )
  assert.equal(deep.oneAndDone, 1)
  assert.deepEqual(
    deep.years.map((y) => [y.label, y.count]),
    [
      ['2024', 2],
      ['2025', 1],
    ]
  )
  assert.equal(deep.lengths.find((l) => l.label === '700+')?.count, 1)

  const shared = sharedShelf(
    mine,
    [
      { id: 'x', user_id: 'u2', title: 'Book 1', author: 'Ann Able', rating: 1, status: 'read' },
      { id: 'y', user_id: 'gone', title: 'Book 2', author: 'Bob Baker', rating: 3, status: 'read' },
    ],
    new Map([['u2', 'Noah']])
  )
  assert.deepEqual(
    shared.readers.map((r) => [r.name, r.books.length, r.gap]),
    [['Noah', 1, 4]]
  )
  assert.equal(shared.splits.length, 1)
  assert.equal(shared.onlyMine, 2)
})
