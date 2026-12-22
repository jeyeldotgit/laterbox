begin;

-- Existing links share a timestamp. Their identity column preserves insertion order.
alter table public.bookmarks add column created_at timestamptz not null default now();

create table public.items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null check (type in ('note', 'image', 'checklist')),
  body text not null default '',
  rows jsonb not null default '[]' check (jsonb_typeof(rows) = 'array'),
  asset uuid,
  filename text,
  tags text[] not null default '{}',
  collection_id uuid,
  favorite boolean not null default false,
  archived boolean not null default false,
  primary key (user_id, id),
  unique (user_id, asset),
  foreign key (user_id, collection_id) references public.collections (user_id, id)
    on delete set null (collection_id),
  check ((type = 'image') = (asset is not null)),
  check (type <> 'note' or length(trim(body)) > 0),
  check (type <> 'checklist' or jsonb_array_length(rows) > 0)
);

alter table public.items enable row level security;
revoke all on public.items from public, anon, authenticated;
grant select, insert, delete on public.items to authenticated;
grant update (body, rows, asset, filename, tags, collection_id, favorite, archived)
  on public.items to authenticated;
create policy "Owners manage their inbox items" on public.items
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inbox-images', 'inbox-images', false, 10485760,
  array['image/jpeg','image/png','image/webp']);

create policy "Private inbox images" on storage.objects
  for all to authenticated
  using (bucket_id = 'inbox-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'inbox-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
