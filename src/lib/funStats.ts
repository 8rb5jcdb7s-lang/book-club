import { todayStr } from './dates'
import { daysToFinish } from './pace'
import type { Book, BookFinish, Profile, Quote, RatingNote } from './types'

export type Vote = { book_id: string; user_id: string }

function average(values: number[]): number | null {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null
}

type Scored = RatingNote & { rating: number }

function scoredOnly(ratingsNotes: RatingNote[]): Scored[] {
  return ratingsNotes.filter((r): r is Scored => r.rating !== null)
}

function groupByBook<T extends { book_id: string }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const row of rows) map.set(row.book_id, [...(map.get(row.book_id) ?? []), row])
  return map
}

// ---------------------------------------------------------------------------
// Club-wide
// ---------------------------------------------------------------------------

/** The book whose scores sit closest together (three or more ratings if any book has them). */
export function mostAgreed(
  books: Book[],
  ratingsNotes: RatingNote[]
): { book: Book; min: number; max: number; count: number } | null {
  const byBook = groupByBook(scoredOnly(ratingsNotes))
  const rows = books
    .map((book) => {
      const scores = (byBook.get(book.id) ?? []).map((r) => r.rating)
      return { book, min: Math.min(...scores), max: Math.max(...scores), count: scores.length }
    })
    .filter((row) => row.count >= 2)
  const enough = rows.some((row) => row.count >= 3) ? rows.filter((row) => row.count >= 3) : rows
  return (
    enough.sort((a, b) => a.max - a.min - (b.max - b.min) || b.count - a.count)[0] ?? null
  )
}

export type Karma = {
  profile: Profile
  /** What everyone else gives this person's picks. */
  received: number
  /** What this person gives everyone else's picks. */
  given: number
  delta: number
}

/** How the club treats each person's picks, next to how they treat everyone else's. */
export function pickKarma(books: Book[], ratingsNotes: RatingNote[], profiles: Profile[]): Karma[] {
  const bookMap = new Map(books.map((b) => [b.id, b]))
  const scored = scoredOnly(ratingsNotes).filter((r) => bookMap.get(r.book_id)?.picked_by)

  return profiles
    .map((profile) => {
      const received = average(
        scored
          .filter((r) => bookMap.get(r.book_id)!.picked_by === profile.id && r.user_id !== profile.id)
          .map((r) => r.rating)
      )
      const given = average(
        scored
          .filter((r) => r.user_id === profile.id && bookMap.get(r.book_id)!.picked_by !== profile.id)
          .map((r) => r.rating)
      )
      return received === null || given === null
        ? null
        : { profile, received, given, delta: received - given }
    })
    .filter((row): row is Karma => row !== null)
    .sort((a, b) => b.delta - a.delta)
}

export type SelfLove = {
  profile: Profile
  /** Their own average score for their own picks. */
  own: number
  /** Everyone else's average for the same books. */
  others: number
  delta: number
  books: Book[]
}

/** How much higher (or lower) people score their own picks than everyone else does. */
export function selfLove(books: Book[], ratingsNotes: RatingNote[], profiles: Profile[]): SelfLove[] {
  const byBook = groupByBook(scoredOnly(ratingsNotes))

  return profiles
    .map((profile) => {
      const rows = books
        .filter((book) => book.picked_by === profile.id)
        .map((book) => {
          const scores = byBook.get(book.id) ?? []
          const own = scores.find((r) => r.user_id === profile.id)?.rating ?? null
          const others = average(scores.filter((r) => r.user_id !== profile.id).map((r) => r.rating))
          return { book, own, others }
        })
        .filter((row): row is { book: Book; own: number; others: number } => row.own !== null && row.others !== null)
      if (rows.length === 0) return null
      const own = average(rows.map((r) => r.own))!
      const others = average(rows.map((r) => r.others))!
      return { profile, own, others, delta: own - others, books: rows.map((r) => r.book) }
    })
    .filter((row): row is SelfLove => row !== null)
    .sort((a, b) => b.delta - a.delta)
}

export type PagesRead = { profile: Profile; pages: number; books: Book[] }

/**
 * Pages each person got through: books they logged a finish for or scored,
 * leaving out the ones they marked as not finished.
 */
export function pagesByMember(
  books: Book[],
  ratingsNotes: RatingNote[],
  finishes: BookFinish[],
  profiles: Profile[]
): PagesRead[] {
  return profiles
    .map((profile) => {
      const mine = ratingsNotes.filter((r) => r.user_id === profile.id)
      const gaveUp = new Set(mine.filter((r) => r.did_not_finish).map((r) => r.book_id))
      const done = new Set([
        ...mine.filter((r) => r.rating !== null).map((r) => r.book_id),
        ...finishes.filter((f) => f.user_id === profile.id).map((f) => f.book_id),
      ])
      const read = books.filter((b) => b.page_count && done.has(b.id) && !gaveUp.has(b.id))
      return { profile, pages: read.reduce((sum, b) => sum + (b.page_count ?? 0), 0), books: read }
    })
    .filter((row) => row.pages > 0)
    .sort((a, b) => b.pages - a.pages)
}

const MOBY_DICK_PAGES = 635

/** A page count as a number of copies of Moby-Dick. */
export function mobyDicks(pages: number): string {
  const copies = pages / MOBY_DICK_PAGES
  const shown = copies >= 10 ? Math.round(copies).toString() : copies.toFixed(1)
  return `${shown} ${shown === '1.0' ? 'copy' : 'copies'} of Moby-Dick`
}

export type LengthSplit = {
  /** Page count where the longer half starts. */
  cutoff: number
  shortAverage: number
  longAverage: number
  shortBooks: Book[]
  longBooks: Book[]
}

/** Splits the rated books into a shorter and a longer half and compares their scores. */
export function lengthVsScore(books: Book[], ratingsNotes: RatingNote[]): LengthSplit | null {
  const byBook = groupByBook(scoredOnly(ratingsNotes))
  const rows = books
    .filter((b) => b.page_count && byBook.has(b.id))
    .map((book) => ({ book, score: average(byBook.get(book.id)!.map((r) => r.rating))! }))
    .sort((a, b) => a.book.page_count! - b.book.page_count!)
  if (rows.length < 4) return null

  const half = Math.floor(rows.length / 2)
  const short = rows.slice(0, half)
  const long = rows.slice(half)
  return {
    cutoff: long[0].book.page_count!,
    shortAverage: average(short.map((r) => r.score))!,
    longAverage: average(long.map((r) => r.score))!,
    shortBooks: short.map((r) => r.book),
    longBooks: long.map((r) => r.book).reverse(),
  }
}

export type DeadlineRecord = {
  profile: Profile
  onTime: number
  /** Books with a due date that this person logged a finish for. */
  total: number
  bestStreak: number
  onTimeBooks: Book[]
  lateBooks: Book[]
}

/** Whether each logged finish landed on or before the book's due date. */
export function deadlineRecords(
  books: Book[],
  finishes: BookFinish[],
  profiles: Profile[]
): DeadlineRecord[] {
  const due = books
    .filter((b) => b.target_finish_date)
    .sort((a, b) => a.target_finish_date!.localeCompare(b.target_finish_date!))

  return profiles
    .map((profile) => {
      const record: DeadlineRecord = {
        profile,
        onTime: 0,
        total: 0,
        bestStreak: 0,
        onTimeBooks: [],
        lateBooks: [],
      }
      let streak = 0
      for (const book of due) {
        const finish = finishes.find((f) => f.book_id === book.id && f.user_id === profile.id)
        if (!finish) continue
        record.total += 1
        if (todayStr(new Date(finish.finished_at)) <= book.target_finish_date!) {
          record.onTime += 1
          record.onTimeBooks.push(book)
          streak += 1
          record.bestStreak = Math.max(record.bestStreak, streak)
        } else {
          record.lateBooks.push(book)
          streak = 0
        }
      }
      return record
    })
    .filter((record) => record.total > 0)
}

export type Era = { key: number; label: string; books: Book[] }

/** Books grouped by the decade they were first published (needs publish_year). */
export function eraBreakdown(books: Book[]): Era[] {
  const eras = new Map<number, Book[]>()
  for (const book of books) {
    if (!book.publish_year) continue
    const key = book.publish_year < 1900 ? 0 : Math.floor(book.publish_year / 10) * 10
    eras.set(key, [...(eras.get(key) ?? []), book])
  }
  return [...eras.entries()]
    .sort(([a], [b]) => a - b)
    .map(([key, list]) => ({
      key,
      label: key === 0 ? 'Pre-1900' : `${key}s`,
      books: list.sort((a, b) => b.publish_year! - a.publish_year!),
    }))
}

// ---------------------------------------------------------------------------
// One member
// ---------------------------------------------------------------------------

export type Drift = { early: number; late: number; delta: number }

/** Their first half of ratings against their second half, in reading order. */
export function ratingDrift(ratingsNotes: RatingNote[], books: Book[], userId: string): Drift | null {
  const bookMap = new Map(books.map((b) => [b.id, b]))
  const mine = scoredOnly(ratingsNotes)
    .filter((r) => r.user_id === userId && bookMap.has(r.book_id))
    .map((r) => ({ rating: r.rating, when: bookMap.get(r.book_id)!.date_finished ?? r.created_at }))
    .sort((a, b) => a.when.localeCompare(b.when))
  if (mine.length < 4) return null

  const half = Math.floor(mine.length / 2)
  const early = average(mine.slice(0, half).map((r) => r.rating))!
  const late = average(mine.slice(mine.length - half).map((r) => r.rating))!
  return { early, late, delta: late - early }
}

export type Badge = {
  key: string
  emoji: string
  name: string
  /** How it's earned. */
  how: string
  earned: boolean
  /** What earned it, e.g. the book. */
  detail?: string
}

/** Every badge, marked earned or not for one member. Only finished books count. */
export function memberBadges({
  userId,
  books,
  ratingsNotes,
  finishes,
  quotes,
  votes,
  profiles,
}: {
  userId: string
  books: Book[]
  ratingsNotes: RatingNote[]
  finishes: BookFinish[]
  quotes: Quote[]
  votes: Vote[]
  profiles: Profile[]
}): Badge[] {
  const shelf = books.filter((b) => b.status === 'finished')
  const bookMap = new Map(shelf.map((b) => [b.id, b]))
  const title = (bookId: string) => bookMap.get(bookId)?.title

  const scored = scoredOnly(ratingsNotes).filter((r) => bookMap.has(r.book_id))
  const byBook = groupByBook(scored)
  const mine = scored.filter((r) => r.user_id === userId)
  const others = (bookId: string) =>
    (byBook.get(bookId) ?? []).filter((r) => r.user_id !== userId).map((r) => r.rating)

  const myFinishes = finishes
    .filter((f) => f.user_id === userId && bookMap.has(f.book_id))
    .map((f) => {
      const book = bookMap.get(f.book_id)!
      return { book, date: todayStr(new Date(f.finished_at)), days: daysToFinish(book.date_started, f.finished_at) }
    })

  const perfect = mine.find((r) => r.rating === 10)
  const cold = [...mine].sort((a, b) => a.rating - b.rating).find((r) => r.rating <= 3)
  const lone = mine.find((r) => {
    const rest = others(r.book_id)
    return r.rating < 5 && rest.length >= 2 && rest.every((score) => score >= 5)
  })
  const hot = mine
    .map((r) => ({ r, rest: average(others(r.book_id)) }))
    .filter((x): x is { r: Scored; rest: number } => x.rest !== null)
    .sort((a, b) => Math.abs(b.r.rating - b.rest) - Math.abs(a.r.rating - a.rest))
    .find((x) => Math.abs(x.r.rating - x.rest) >= 3)

  const crowd = shelf
    .filter((b) => b.picked_by === userId)
    .map((book) => ({ book, scores: (byBook.get(book.id) ?? []).map((r) => r.rating) }))
    .filter((x) => x.scores.length >= 2)
    .map((x) => ({ book: x.book, score: average(x.scores)! }))
    .sort((a, b) => b.score - a.score)
    .find((x) => x.score >= 8)

  const allBooks = new Map(books.map((b) => [b.id, b]))
  const crowned = votes
    .filter((v) => v.user_id === userId)
    .map((v) => allBooks.get(v.book_id))
    .find((book) => book && book.status !== 'queued')

  const photo = myFinishes.find((f) => f.book.target_finish_date === f.date)
  const speedy = [...myFinishes]
    .filter((f): f is typeof f & { days: number } => f.days !== null)
    .sort((a, b) => a.days - b.days)
    .find((f) => f.days <= 7)

  const firstAcross = shelf.find((book) => {
    const order = finishes
      .filter((f) => f.book_id === book.id)
      .sort((a, b) => a.finished_at.localeCompare(b.finished_at))
    return order.length >= 2 && order[0].user_id === userId
  })

  const deadlines = deadlineRecords(
    shelf,
    finishes,
    profiles.filter((p) => p.id === userId)
  )[0]

  const gaveUp = new Set(
    ratingsNotes.filter((r) => r.user_id === userId && r.did_not_finish).map((r) => r.book_id)
  )
  const completed = new Set([...mine.map((r) => r.book_id), ...myFinishes.map((f) => f.book.id)])
  const marathon = shelf
    .filter((b) => (b.page_count ?? 0) >= 500 && completed.has(b.id) && !gaveUp.has(b.id))
    .sort((a, b) => b.page_count! - a.page_count!)[0]

  const ratedAll = shelf.length >= 3 && shelf.every((b) => mine.some((r) => r.book_id === b.id))
  const quoteCount = quotes.filter((q) => q.user_id === userId).length
  const noteCount = ratingsNotes.filter(
    (r) => r.user_id === userId && bookMap.has(r.book_id) && r.notes?.trim()
  ).length

  const badge = (
    key: string,
    emoji: string,
    name: string,
    how: string,
    earned: unknown,
    detail?: string
  ): Badge => ({ key, emoji, name, how, earned: Boolean(earned), detail: earned ? detail : undefined })

  return [
    badge('perfect', '💯', 'Perfect 10', 'Give a book a 10', perfect, perfect && title(perfect.book_id)),
    badge('cold', '🧊', 'Ice cold', 'Give a book a 3 or lower', cold, cold && title(cold.book_id)),
    badge(
      'lone',
      '🐺',
      'Lone wolf',
      'Be the only one to score a book under 5',
      lone,
      lone && title(lone.book_id)
    ),
    badge(
      'hot',
      '🌶️',
      'Hot take',
      'Score a book 3 or more points away from everyone else',
      hot,
      hot && title(hot.r.book_id)
    ),
    badge(
      'crowd',
      '🎯',
      'Crowd pleaser',
      'Pick a book the club scores 8 or higher',
      crowd,
      crowd && `${crowd.book.title} (${crowd.score.toFixed(1)})`
    ),
    badge(
      'kingmaker',
      '👑',
      'Kingmaker',
      'Thumbs-up a Want to Read book that gets picked',
      crowned,
      crowned?.title
    ),
    badge('photo', '📸', 'Photo finish', 'Finish on the due date itself', photo, photo?.book.title),
    badge(
      'speed',
      '⚡',
      'Speed reader',
      'Finish a book within a week',
      speedy,
      speedy && `${speedy.book.title}, ${speedy.days} ${speedy.days === 1 ? 'day' : 'days'}`
    ),
    badge('first', '🥇', 'First across', 'Be the first to finish a book', firstAcross, firstAcross?.title),
    badge(
      'streak',
      '🔥',
      'On a roll',
      'Meet three deadlines in a row',
      (deadlines?.bestStreak ?? 0) >= 3,
      `${deadlines?.bestStreak} in a row`
    ),
    badge(
      'marathon',
      '🏔️',
      'Marathoner',
      'Get through a book of 500 pages or more',
      marathon,
      marathon && `${marathon.title}, ${marathon.page_count} pages`
    ),
    badge(
      'complete',
      '📚',
      'Completionist',
      'Rate every book the club has finished',
      ratedAll,
      `All ${shelf.length} rated`
    ),
    badge('magpie', '✍️', 'Magpie', 'Save five quotes', quoteCount >= 5, `${quoteCount} saved`),
    badge('reviewer', '📝', 'Reviewer', 'Write your thoughts on five books', noteCount >= 5, `${noteCount} written`),
  ]
}
