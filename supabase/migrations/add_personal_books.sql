-- Personals: books a member reads outside the club, shown on their profile.
-- Kept in their own table so they never mix with the books read together.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

create table if not exists public.personal_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  author text,
  cover_url text,
  page_count integer,
  publish_year integer,
  open_library_id text,
  status text not null default 'read' check (status in ('reading', 'read')),
  -- Stars out of five, like Goodreads; half stars allowed.
  rating numeric(2, 1) check (rating is null or (rating >= 0.5 and rating <= 5)),
  date_started date,
  date_finished date,
  note text,
  -- Where it came from: added by hand, or brought in from Goodreads.
  source text not null default 'manual' check (source in ('manual', 'goodreads')),
  goodreads_book_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Importing the same Goodreads book twice updates it instead of doubling it.
  unique (user_id, goodreads_book_id)
);

create index if not exists personal_books_user_idx on public.personal_books (user_id);

alter table public.personal_books enable row level security;

drop policy if exists "Personal books are viewable by authenticated users" on public.personal_books;
create policy "Personal books are viewable by authenticated users"
  on public.personal_books for select
  to authenticated
  using (true);

drop policy if exists "Users can manage their own personal books" on public.personal_books;
create policy "Users can manage their own personal books"
  on public.personal_books for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- A member's Goodreads profile number, for keeping Personals up to date.
alter table public.profiles add column if not exists goodreads_user_id text;
