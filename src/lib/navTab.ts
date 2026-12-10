/**
 * Which main tab a page belongs to. A book's page sits under History unless
 * the club hasn't read it yet: a book on the list belongs to Want to Read,
 * and the one being read now belongs to Home.
 */
export function tabFor(pathname: string, bookTabs: Record<string, string>): string | null {
  const book = pathname.match(/^\/books\/([^/]+)/)
  if (book && bookTabs[book[1]]) return bookTabs[book[1]]
  if (pathname === '/') return '/'
  return ['/books', '/want-to-read', '/stats'].find((href) => pathname.startsWith(href)) ?? null
}
