'use server'

import { revalidatePath } from 'next/cache'
import { bookDetails, matchImportedBook, type BookMatch } from '@/lib/bookApi'
import { lookUpCover } from '@/lib/covers'
import { todayStr } from '@/lib/dates'
import { sameAuthor } from '@/lib/names'
import { tidyAuthor, tidyTitle } from '@/lib/tidy'
import type { ImportedBook } from '@/lib/goodreadsCsv'
import { isClubRead, type ClubRead, type PersonalBookFields } from '@/lib/personals'
import { createClient } from '@/lib/supabase/server'
import { getSessionUser } from '@/lib/supabase/user'

type Result = { error?: string } | undefined

const NOT_READY =
  'Personals isn’t switched on yet: the personal_books table needs adding in Supabase first.'

function friendly(error: { message: string; code?: string }): string {
  // 42P01 / PGRST205: the table hasn't been created yet.
  if (error.code === '42P01' || error.code === 'PGRST205' || /personal_books/.test(error.message)) {
    return NOT_READY
  }
  return 'Couldn’t save that. Try again in a moment.'
}

// 42703 / PGRST204: a column that a later migration adds isn't there yet.
const missingColumn = (error: { code?: string }) =>
  error.code === '42703' || error.code === 'PGRST204'

async function signedIn() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await getSessionUser(supabase)
  return { supabase, user }
}

function cleanFields(fields: PersonalBookFields) {
  const rating =
    fields.rating !== null && fields.rating >= 0.5 && fields.rating <= 5
      ? Math.round(fields.rating * 2) / 2
      : null
  const date =
    fields.date_finished && /^\d{4}-\d{2}-\d{2}$/.test(fields.date_finished)
      ? fields.date_finished
      : null
  return {
    status: fields.status === 'reading' ? ('reading' as const) : ('read' as const),
    rating,
    date_finished: fields.status === 'reading' ? null : date,
    note: fields.note?.trim().slice(0, 2000) || null,
  }
}

/** Adds a book to the signed-in member's Personals, from the search or as typed. */
export async function addPersonalBook(
  input: { match?: BookMatch; title?: string },
  fields: PersonalBookFields
): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const title = tidyTitle(input.match?.title ?? input.title ?? '')
  if (!title) return { error: 'Give the book a title.' }

  // Failing to fetch the extras shouldn't stop the book being added.
  const match = input.match
  const details = match ? await bookDetails(match).catch(() => null) : null
  const cleaned = cleanFields(fields)

  const row = {
    user_id: user.id,
    title,
    author: details?.author ?? match?.author ?? null,
    cover_url: details?.coverUrl ?? null,
    page_count: details?.pageCount ?? match?.pageCount ?? null,
    publish_year: match?.year && match.year > 0 && match.year <= 2100 ? match.year : null,
    open_library_id: details?.openLibraryId ?? match?.key ?? null,
    ...cleaned,
    date_finished: cleaned.status === 'read' ? (cleaned.date_finished ?? todayStr()) : null,
    source: 'manual',
  }
  const extras = { synopsis: details?.synopsis ?? null, genre: details?.genre ?? null }
  let { error } = await supabase.from('personal_books').insert({ ...row, ...extras })
  // Before the synopsis and genre columns exist, save the rest.
  if (error && missingColumn(error)) ({ error } = await supabase.from('personal_books').insert(row))
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return undefined
}

/** Changes the rating, dates or note on one of the member's own personal books. */
export async function savePersonalBook(id: string, fields: PersonalBookFields): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase
    .from('personal_books')
    .update({ ...cleanFields(fields), updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return undefined
}

export async function deletePersonalBook(id: string): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase
    .from('personal_books')
    .delete()
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return undefined
}

// Covers come from the picker, which only offers these sources.
const COVER_SOURCE = /^https:\/\/([a-z0-9-]+\.mzstatic\.com|covers\.openlibrary\.org)\//i

/** The member's own choice of cover for one of their personal books. */
export async function setPersonalCover(id: string, url: string): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  if (url && !COVER_SOURCE.test(url)) return { error: 'Pick a cover from the list.' }
  const { error } = await supabase
    .from('personal_books')
    .update({ cover_url: url || null, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', user.id)
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return undefined
}

/**
 * Brings in one batch of books from a Goodreads export. A book that was
 * imported before is updated rather than added twice, so re-uploading a
 * fresh export is how Personals is brought up to date.
 */
export async function importGoodreadsBooks(
  books: ImportedBook[],
  includeReviews: boolean
): Promise<{ error?: string; saved?: number; clubReads?: number }> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  if (books.length > 20) return { error: 'Too many books in one go.' }

  // The club's own readings stay out of Personals. With no finish date, the
  // day it was shelved on Goodreads is the next best clue to when it was read.
  const { data: club } = await supabase
    .from('books')
    .select('title, author, status, date_started, created_at')
  const wanted = books.filter((b) => b.goodreads_book_id && b.title)
  const mine = wanted.filter(
    (b) =>
      !isClubRead(
        {
          title: String(b.title),
          author: b.author,
          status: b.status,
          date: b.date_finished ?? b.date_added,
        },
        (club as ClubRead[] | null) ?? []
      )
  )
  const clubReads = wanted.length - mine.length

  const rows = await Promise.all(
    mine.map(async (b) => {
      const isbn = b.isbn && /^[0-9Xx]{10,13}$/.test(b.isbn) ? b.isbn : null
      // Which book of our own catalogue it is, for the cover and page count.
      // The title arrives already shortened to the name the book goes by.
      const match = await matchImportedBook(String(b.title), b.author).catch(() => null)
      // Goodreads' wording stays, unless it only differs from the catalogue's
      // by where the spaces fall ("Green Lights" is really "Greenlights").
      const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
      const title =
        match && match.title !== String(b.title) && squash(match.title) === squash(String(b.title))
          ? match.title
          : String(b.title)
      const author = b.author
      // Everything our own search would fill in for it: synopsis, genre, cover.
      const details = match
        ? await bookDetails({ ...match, title, author }).catch(() => null)
        : null
      const found =
        details?.coverUrl ??
        (await lookUpCover(title, author).catch(() => null)) ??
        (match?.coverId ? `https://covers.openlibrary.org/b/id/${match.coverId}-L.jpg` : null)
      return {
        user_id: user.id,
        goodreads_book_id: String(b.goodreads_book_id).slice(0, 40),
        title: title.slice(0, 300),
        author: author ? String(author).slice(0, 200) : null,
        open_library_id: match?.key ?? null,
        // Found the way the rest of the site finds covers; failing that, Open
        // Library's picture of that exact edition. The page draws a cover if
        // there's still none.
        cover_url:
          found ??
          (isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false` : null),
        page_count: b.page_count ?? match?.pageCount ?? null,
        publish_year: b.publish_year ?? match?.year ?? null,
        status: b.status === 'reading' ? 'reading' : 'read',
        rating: b.rating !== null && b.rating >= 1 && b.rating <= 5 ? b.rating : null,
        date_finished: b.status === 'read' ? b.date_finished : null,
        source: 'goodreads',
        ...(details?.synopsis ? { synopsis: details.synopsis } : {}),
        ...(details?.genre ? { genre: details.genre } : {}),
        updated_at: new Date().toISOString(),
        ...(includeReviews ? { note: b.review ? String(b.review).slice(0, 2000) : null } : {}),
      }
    })
  )
  if (rows.length === 0) return { saved: 0, clubReads }

  const save = (list: object[]) =>
    supabase.from('personal_books').upsert(list, { onConflict: 'user_id,goodreads_book_id' })
  // Rows in one upsert must all carry the same columns.
  const full = rows.map((r) => ({ synopsis: null, genre: null, ...r }))
  let { error } = await save(full)
  if (error && missingColumn(error)) {
    const bare = full.map((r) => {
      const copy: Record<string, unknown> = { ...r }
      delete copy.synopsis
      delete copy.genre
      return copy
    })
    ;({ error } = await save(bare))
  }
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return { saved: rows.length, clubReads }
}

/** Takes every Goodreads-imported book off the member's Personals again. */
export async function removeGoodreadsImport(): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase
    .from('personal_books')
    .delete()
    .eq('user_id', user.id)
    .eq('source', 'goodreads')
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  return undefined
}

/**
 * Swaps a personal book for the one picked from our own search: its title,
 * author, cover and details. The member's rating, dates and note are kept.
 * For imported books the automatic matching couldn't place.
 */
export async function rematchPersonalBook(id: string, match: BookMatch): Promise<Result> {
  const { supabase, user } = await signedIn()
  if (!user) return { error: 'Sign in first.' }
  if (!match?.key || !match.title) return { error: 'Pick a book from the list.' }

  // The same author means the same book under another of its titles (a UK
  // title, the original): the member's own wording stays, and the search
  // only supplies the identity and details. A different author means the
  // entry really was the wrong book.
  const { data: current } = await supabase
    .from('personal_books')
    .select('title, author')
    .eq('id', id)
    .eq('user_id', user.id)
    .maybeSingle()
  const sameWork =
    current?.author && sameAuthor(current.author, match.authorNames ?? [match.author])
  const title = tidyTitle(sameWork && current?.title ? current.title : match.title)
  const author = tidyAuthor(sameWork ? current?.author : match.author)

  const details = await bookDetails({ ...match, title, author }).catch(() => null)
  const row = {
    title: title.slice(0, 300),
    author,
    open_library_id: match.key,
    updated_at: new Date().toISOString(),
    // Only replace what the search actually knows.
    ...(details?.coverUrl ? { cover_url: details.coverUrl } : {}),
    ...((details?.pageCount ?? match.pageCount)
      ? { page_count: details?.pageCount ?? match.pageCount }
      : {}),
    ...(match.year && match.year > 0 && match.year <= 2100 ? { publish_year: match.year } : {}),
  }
  const extras = { synopsis: details?.synopsis ?? null, genre: details?.genre ?? null }
  const update = (values: object) =>
    supabase.from('personal_books').update(values).eq('id', id).eq('user_id', user.id)
  let { error } = await update({ ...row, ...extras })
  if (error && missingColumn(error)) ({ error } = await update(row))
  if (error) return { error: friendly(error) }

  revalidatePath('/members', 'layout')
  revalidatePath('/favorites')
  revalidatePath(`/personals/${id}`)
  return undefined
}
