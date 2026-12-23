begin;

alter table public.bookmarks add column reminder_at timestamptz;
alter table public.items add column reminder_at timestamptz;

grant update (reminder_at) on public.bookmarks to authenticated;
grant update (reminder_at) on public.items to authenticated;

commit;
