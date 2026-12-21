begin;

create table public.collections (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  icon text not null,
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  primary key (user_id, id)
);

alter table public.collections enable row level security;
revoke all on public.collections from public, anon, authenticated;
grant select, insert, delete on public.collections to authenticated;
grant update (name, icon, color) on public.collections to authenticated;
create policy "Owners manage their collections" on public.collections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.bookmarks
  add column favorite boolean not null default false,
  add column archived boolean not null default false,
  add column title text not null default '',
  add column notes text not null default '',
  add column collection_id uuid,
  add constraint bookmarks_collection_owner foreign key (user_id, collection_id)
    references public.collections (user_id, id) on delete set null (collection_id);

create index bookmarks_by_collection on public.bookmarks (user_id, collection_id);
grant update (url, tags, title, notes, favorite, archived, collection_id)
  on public.bookmarks to authenticated;

commit;
