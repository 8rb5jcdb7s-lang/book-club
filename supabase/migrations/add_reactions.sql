-- Emoji reactions on other people's notes and saved quotes.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  note_id uuid references public.ratings_notes (id) on delete cascade,
  quote_id uuid references public.quotes (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  check ((note_id is null) <> (quote_id is null))
);

create unique index if not exists reactions_one_per_note
  on public.reactions (user_id, note_id, emoji) where note_id is not null;
create unique index if not exists reactions_one_per_quote
  on public.reactions (user_id, quote_id, emoji) where quote_id is not null;

alter table public.reactions enable row level security;

drop policy if exists "Reactions are viewable by authenticated users" on public.reactions;
create policy "Reactions are viewable by authenticated users"
  on public.reactions for select
  to authenticated
  using (true);

drop policy if exists "Users can manage their own reactions" on public.reactions;
create policy "Users can manage their own reactions"
  on public.reactions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
