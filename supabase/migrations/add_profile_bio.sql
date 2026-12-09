-- A one-line bio each member can write for their profile page.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

alter table public.profiles
  add column if not exists bio text;
