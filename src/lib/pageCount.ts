// A book's length when Open Library has no ready-made figure for the work:
// worked out from its editions instead. Kept free of imports so it can be
// checked on its own.

export type EditionPages = { number_of_pages?: number; pagination?: string }

/** One edition's page count: the number if given, else read from text like "xii, 320 p." */
function pagesOf(edition: EditionPages): number | null {
  if (edition.number_of_pages && edition.number_of_pages > 0) return edition.number_of_pages
  const numbers = (edition.pagination?.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 20)
  return numbers.length > 0 ? Math.max(...numbers) : null
}

/** The middle page count across a work's editions, or null if none say. */
export function medianPages(editions: EditionPages[]): number | null {
  const counts = editions
    .map(pagesOf)
    .filter((n): n is number => n !== null && n < 5000)
    .sort((a, b) => a - b)
  if (counts.length === 0) return null
  return counts[Math.floor((counts.length - 1) / 2)]
}
