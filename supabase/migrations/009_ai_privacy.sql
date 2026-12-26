begin;

alter table public.profiles
  add column ai_processing boolean not null default false,
  add column ai_consent_version bigint not null default 0;

-- A withdrawal followed by a new opt-in must still invalidate in-flight work.
create function public.track_ai_consent() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.ai_consent_version := new.ai_processing::integer;
  else
    new.ai_consent_version := old.ai_consent_version
      + (new.ai_processing is distinct from old.ai_processing)::integer;
  end if;
  return new;
end;
$$;
create trigger track_ai_consent before insert or update on public.profiles
  for each row execute function public.track_ai_consent();

-- RLS limits callers to their own profile. Trusted queue functions may also
-- check the owner of a job when running without a user session.
create function public.ai_processing_enabled(owner uuid) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.user_id = owner and p.ai_processing
  )
$$;

create function public.ai_can_access_save(source_table text, save_id text) returns boolean
language sql stable security invoker set search_path = ''
as $$
  select case source_table
    when 'bookmarks' then exists (
      select 1 from public.bookmarks b where b.user_id = auth.uid() and b.id::text = save_id
    )
    when 'items' then exists (
      select 1 from public.items i where i.user_id = auth.uid() and i.id::text = save_id
    )
    else false
  end
$$;

-- Both null arguments mean an account-level query. Partial references fail closed.
create function public.ai_processing_scope(source_table text, save_id text)
returns table (owner_id uuid, consent_version bigint)
language sql stable security invoker set search_path = ''
as $$
  select p.user_id, p.ai_consent_version from public.profiles p
  where p.user_id = auth.uid() and p.ai_processing
    and ((source_table is null and save_id is null)
      or public.ai_can_access_save(source_table, save_id))
$$;

revoke all on function public.track_ai_consent(),
  public.ai_processing_enabled(uuid), public.ai_can_access_save(text,text),
  public.ai_processing_scope(text,text) from public, anon;
grant execute on function public.ai_processing_enabled(uuid) to authenticated, service_role;
grant execute on function public.ai_can_access_save(text,text),
  public.ai_processing_scope(text,text) to authenticated;

commit;
