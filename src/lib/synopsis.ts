const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
}

/**
 * Tidies a synopsis from Apple Books (HTML) or Open Library (Markdown with
 * link lists and source notes tacked on) into plain paragraphs.
 */
export function cleanSynopsis(raw: string | null | undefined): string | null {
  if (!raw) return null
  let text = raw.replace(/\r\n?/g, '\n')

  // HTML: line breaks and paragraphs become newlines, other tags go.
  text = text
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h\d)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)

  // Open Library: everything after a rule, or from a "see also" style list on,
  // is housekeeping rather than synopsis.
  text = text.split(/\n\s*(?:-{3,}|\*{3,}|_{3,})\s*(?:\n|$)/)[0]
  text = text.split(/\n\s*(?:\*\*)?(?:also contained in|contains|contained in|see also|sources?)\b[^\n]*:/i)[0]

  text = text
    // "[1]: https://…" reference definitions and "([source][1])" notes
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, '')
    .replace(/\(?\[source\]\[[^\]]*\]\)?/gi, '')
    .replace(/\s*\(source:[^)]*\)/gi, '')
    // Markdown links keep their text; bare links go.
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)[^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/\(?https?:\/\/\S+\)?/g, '')
    // Markdown emphasis and headings
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')

  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return text || null
}
