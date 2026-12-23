begin;

alter table public.bookmarks add column pinned boolean not null default false;
alter table public.items add column pinned boolean not null default false;

grant update (pinned) on public.bookmarks to authenticated;
grant update (pinned) on public.items to authenticated;

commit;
