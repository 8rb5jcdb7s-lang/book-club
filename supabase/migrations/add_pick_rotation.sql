-- Someone trying the club out has a profile but isn't in the picking rotation.
alter table public.profiles
  add column if not exists in_pick_rotation boolean not null default true;

notify pgrst, 'reload schema';
