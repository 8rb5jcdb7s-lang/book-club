-- A member the admin has removed is hidden, not deleted: their profile and
-- everything they added stop showing for everyone until they are shown again.
alter table public.profiles
  add column if not exists hidden boolean not null default false;

create or replace function public.member_hidden(uid uuid)
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce((select hidden from public.profiles where id = uid), false)
$$;

drop policy if exists "Hidden members are not shown" on public.profiles;
create policy "Hidden members are not shown"
  on public.profiles as restrictive for select
  to authenticated
  using (not hidden);

do $$
declare t text;
begin
  foreach t in array array[
    'ratings_notes', 'quotes', 'book_votes', 'book_finishes',
    'comments', 'reactions', 'personal_books'
  ] loop
    execute format('drop policy if exists "Hidden members are not shown" on public.%I', t);
    execute format(
      'create policy "Hidden members are not shown" on public.%I as restrictive for select to authenticated using (not public.member_hidden(user_id))',
      t
    );
  end loop;
end $$;

notify pgrst, 'reload schema';
