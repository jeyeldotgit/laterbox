begin;

-- Keep the original private bucket and owner policies for all attachments.
alter table public.items
  drop constraint items_type_check,
  drop constraint items_check,
  add column size_bytes integer,
  add column duration_ms integer,
  add constraint items_type_check check (type in ('note','checklist','image','pdf','voice')),
  add constraint items_asset_check check ((type in ('image','pdf','voice')) = (asset is not null)),
  add constraint items_size_check check (type not in ('pdf','voice') or
    (size_bytes is not null and size_bytes between 1 and 10485760)),
  add constraint items_duration_check check (type <> 'voice' or
    (duration_ms is not null and duration_ms > 0));

grant update (size_bytes,duration_ms) on public.items to authenticated;

update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf',
  'audio/webm','audio/mp4','audio/ogg']
where id = 'inbox-images' and public = false;

commit;
