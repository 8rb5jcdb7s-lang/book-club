-- Push notifications for the home-screen app: one row per device a member
-- has turned notifications on for, and a per-member list of the kinds of
-- notification they've switched off.
-- Run this in the Supabase SQL Editor (Project > SQL Editor > New query)

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_id on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Members only ever see and change their own devices; the server sends with
-- the secret key.
drop policy if exists "Users can manage their own push subscriptions" on public.push_subscriptions;
create policy "Users can manage their own push subscriptions"
  on public.push_subscriptions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Replies and reactions start switched off; everything else starts on.
alter table public.profiles
  add column if not exists push_muted text[] not null default '{replies}';
