-- Year each book was first published, for the "by era" chart on the Stats page.
alter table public.books add column if not exists publish_year int;
