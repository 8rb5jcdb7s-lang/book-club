-- Personals: a synopsis and genre for each book, so it can have a hover
-- preview and a page of its own like the club's books.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

alter table public.personal_books add column if not exists synopsis text;
alter table public.personal_books add column if not exists genre text;

notify pgrst, 'reload schema';
