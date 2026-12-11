export type BookStatus = 'queued' | 'reading' | 'finished'

export type Profile = {
  id: string
  display_name: string
  avatar_url: string | null
  /** Present once supabase/migrations/add_profile_bio.sql has been run. */
  bio?: string | null
  /**
   * False for someone trying the club out, who isn't asked to pick books yet.
   * Present once supabase/migrations/add_pick_rotation.sql has been run.
   */
  in_pick_rotation?: boolean | null
  /** Removed by the admin: nothing of theirs is shown until they are shown again. */
  hidden?: boolean | null
  created_at: string
}

export type Book = {
  id: string
  title: string
  author: string | null
  cover_url: string | null
  page_count: number | null
  genre: string | null
  open_library_id: string | null
  status: BookStatus
  picked_by: string | null
  date_started: string | null
  date_finished: string | null
  target_finish_date: string | null
  pages_read_so_far: number
  synopsis: string | null
  goodreads_id: string | null
  amazon_asin: string | null
  /** Present once supabase/migrations/add_publish_year.sql has been run. */
  publish_year?: number | null
  created_at: string
}

export type RatingNote = {
  id: string
  book_id: string
  user_id: string
  rating: number | null
  notes: string | null
  /** Present once supabase/migrations/add_did_not_finish.sql has been run. */
  did_not_finish?: boolean | null
  created_at: string
  updated_at: string
}

export type Quote = {
  id: string
  book_id: string
  user_id: string
  quote_text: string
  page_number: number | null
  created_at: string
}

export type BookFinish = {
  id: string
  book_id: string
  user_id: string
  finished_at: string
}
