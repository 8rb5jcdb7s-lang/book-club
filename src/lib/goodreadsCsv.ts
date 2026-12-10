// Reads the file Goodreads gives you under My Books > Import and export.
// Kept free of imports so it can be checked on its own.

export type ImportedBook = {
  goodreads_book_id: string
  title: string
  author: string | null
  isbn: string | null
  page_count: number | null
  publish_year: number | null
  status: 'reading' | 'read'
  /** Stars out of five; null when the book wasn't rated. */
  rating: number | null
  date_finished: string | null
  date_added: string | null
  review: string | null
}

/** Splits CSV text into rows of cells, coping with quotes, commas and line breaks inside cells. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^﻿/, '')
  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"'
          i += 1
        } else quoted = false
      } else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i += 1
      row.push(cell)
      cell = ''
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

/**
 * The name a book goes by, the way our own search shows it: Goodreads' full
 * catalogue title without the series note, the subtitle or the "..., or ..."
 * alternative. "The Hobbit, or There and Back Again" becomes "The Hobbit".
 * A subtitle that says which volume it is stays ("My Struggle: Book Two").
 */
export function commonTitle(full: string): string {
  let title = full
    .replace(/\s+/g, ' ')
    .trim()
    // "Dune (Dune, #1)", "The Laws of Medicine (TED Books)"
    .replace(/\s*\([^()]*\)\s*$/, '')
  const colon = title.search(/\s*[:—–] /)
  if (colon > 0 && !/^\W*(book|volume|vol\.?|part)\b|^\W*\d/i.test(title.slice(colon))) {
    title = title.slice(0, colon)
  }
  title = title.replace(/(.{3,}?), or,? .+$/i, '$1')
  // A title wrapped in quotes keeps them only if they still pair up.
  if (/^"[^"]*$/.test(title)) title = title.slice(1)
  return title.trim() || full.trim()
}

// Goodreads writes dates as 2024/05/31.
function isoDate(value: string): string | null {
  const m = value.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/)
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null
}

function wholeNumber(value: string, max: number): number | null {
  const n = Number.parseInt(value, 10)
  return Number.isFinite(n) && n > 0 && n <= max ? n : null
}

// Reviews arrive with <br/> and the odd tag.
function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()
}

/**
 * The read and currently-reading books in a Goodreads export. Books on the
 * "to-read" shelf are left out. `error` says so when the file isn't one.
 */
export function readGoodreadsExport(text: string): {
  books: ImportedBook[]
  skipped: number
  error: string | null
} {
  const rows = parseCsv(text)
  const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? []
  const col = (name: string) => header.indexOf(name)
  const at = { id: col('book id'), title: col('title'), shelf: col('exclusive shelf') }
  if (at.id < 0 || at.title < 0 || at.shelf < 0) {
    return {
      books: [],
      skipped: 0,
      error:
        'That doesn’t look like a Goodreads export. It should be the goodreads_library_export.csv file.',
    }
  }
  const cell = (row: string[], name: string) => {
    const i = col(name)
    return i >= 0 ? (row[i] ?? '').trim() : ''
  }

  const books: ImportedBook[] = []
  let skipped = 0
  for (const row of rows.slice(1)) {
    const shelf = cell(row, 'exclusive shelf')
    const id = cell(row, 'book id')
    const title = cell(row, 'title')
    if (!id || !title || (shelf !== 'read' && shelf !== 'currently-reading')) {
      skipped += 1
      continue
    }
    // ISBNs are written as ="9780123456789" so spreadsheets keep the zeros.
    const isbn = (cell(row, 'isbn13') || cell(row, 'isbn')).replace(/[^0-9Xx]/g, '')
    const stars = wholeNumber(cell(row, 'my rating'), 5)
    const review = plainText(cell(row, 'my review'))
    books.push({
      goodreads_book_id: id,
      title: commonTitle(title),
      author: cell(row, 'author').replace(/\s+/g, ' ') || null,
      isbn: isbn || null,
      page_count: wholeNumber(cell(row, 'number of pages'), 20000),
      publish_year:
        wholeNumber(cell(row, 'original publication year'), 2100) ??
        wholeNumber(cell(row, 'year published'), 2100),
      status: shelf === 'read' ? 'read' : 'reading',
      rating: stars,
      date_finished: shelf === 'read' ? isoDate(cell(row, 'date read')) : null,
      date_added: isoDate(cell(row, 'date added')),
      review: review ? review.slice(0, 2000) : null,
    })
  }
  return { books, skipped, error: null }
}
