-- Replies under other people's notes and saved quotes.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  note_id uuid references public.ratings_notes (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  check ((note_id is null) <> (quote_id is null))
);

create index if not exists comments_note_id on public.comments (note_id);
create index if not exists comments_quote_id on public.comments (quote_id);

alter table public.comments enable row level security;

drop policy if exists "Replies are viewable by authenticated users" on public.comments;
create policy "Replies are viewable by authenticated users"
  on public.comments for select
  to authenticated
  using (true);

drop policy if exists "Users can manage their own replies" on public.comments;
create policy "Users can manage their own replies"
  on public.comments for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
