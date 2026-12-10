// Quick checks of the rules that are easy to break without noticing.
// Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reminderDue } from '../src/lib/reminders.ts'
import { sizedCoverUrl } from '../src/lib/covers.ts'
import { DEFAULT_MUTED, isPushKind, mutedKinds } from '../src/lib/pushKinds.ts'
import { singleEmoji } from '../src/lib/reactions.ts'

test('deadline reminders fire a week before, a day before and on the day', () => {
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-01-25'), { kind: 'week_left', daysLeft: 7 })
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-01-31'), { kind: 'day_left', daysLeft: 1 })
  assert.deepEqual(reminderDue('2026-01-01', '2026-02-01', '2026-02-01'), { kind: 'due_today', daysLeft: 0 })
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
  const apple = 'https://is1-ssl.mzstatic.com/image/thumb/Publication116/v4/aa/bb/cover.jpg/600x600bb.jpg'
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
})

test('page count falls back to the editions, reading text like "320 p."', async () => {
  const { medianPages } = await import('../src/lib/pageCount.ts')
  assert.equal(medianPages([{ pagination: '320' }, {}, { pagination: 'xii, 320 p.' }]), 320)
  assert.equal(medianPages([{ number_of_pages: 300 }, { number_of_pages: 320 }, { pagination: '900' }]), 320)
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
