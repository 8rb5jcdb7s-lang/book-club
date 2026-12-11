-- Each member's five favourite books, from the club's list or their own
-- Personals, with a few words on why.
create table if not exists public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  book_id uuid references public.books (id) on delete cascade,
  personal_book_id uuid references public.personal_books (id) on delete cascade,
  note text,
  position int not null default 0,
  created_at timestamptz not null default now(),
  check ((book_id is null) <> (personal_book_id is null))
);

create unique index if not exists favorites_one_per_book
  on public.favorites (user_id, book_id) where book_id is not null;
create unique index if not exists favorites_one_per_personal
  on public.favorites (user_id, personal_book_id) where personal_book_id is not null;

alter table public.favorites enable row level security;

drop policy if exists "Favorites are viewable by authenticated users" on public.favorites;
create policy "Favorites are viewable by authenticated users"
  on public.favorites for select
  to authenticated
  using (true);

drop policy if exists "Users can manage their own favorites" on public.favorites;
create policy "Users can manage their own favorites"
  on public.favorites for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- A removed member's favourites go with the rest of their things.
drop policy if exists "Hidden members are not shown" on public.favorites;
create policy "Hidden members are not shown"
  on public.favorites as restrictive for select
  to authenticated
  using (not public.member_hidden(user_id));

-- Never more than five each, whatever the app sends.
create or replace function public.favorites_limit()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if (select count(*) from public.favorites where user_id = new.user_id) >= 5 then
    raise exception 'Five favorites at most';
  end if;
  return new;
end;
$$;

drop trigger if exists favorites_limit on public.favorites;
create trigger favorites_limit
  before insert on public.favorites
  for each row execute procedure public.favorites_limit();

notify pgrst, 'reload schema';
