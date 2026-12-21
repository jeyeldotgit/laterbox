begin;

create table public.bookmarks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  url text not null check (url ~ '^https?://[^/[:space:]]+'),
  url_key text generated always as (md5(url)) stored,
  tags text[] not null default '{}',
  read boolean not null default false,
  meta jsonb,
  unique (user_id, url_key)
);
create index bookmarks_by_owner on public.bookmarks (user_id, id desc);

alter table public.bookmarks enable row level security;
revoke all on public.bookmarks from public, anon, authenticated;
grant select, insert, delete on public.bookmarks to authenticated;
grant update (read, meta) on public.bookmarks to authenticated;
create policy "Owners manage their bookmarks" on public.bookmarks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
