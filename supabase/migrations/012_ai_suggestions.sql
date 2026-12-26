begin;

create table laterbox_ai.suggestions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  job_id uuid not null,
  kind text not null check (kind in ('tag','collection')),
  value text not null,
  label text not null,
  unique (job_id,kind,value),
  foreign key (owner_id,job_id) references laterbox_ai.jobs(owner_id,id) on delete cascade
);
alter table laterbox_ai.suggestions enable row level security;

-- Recompute eligibility at generation, display and acceptance. Provider text
-- cannot create tags, name a foreign collection or replace the displayed label.
create function laterbox_ai.options_for(account uuid, source text, target text)
returns table(kind text, value text, label text)
language sql stable set search_path = '' as $$
  with current_save as (
    select tags,collection_id from public.items
      where source = 'items' and user_id = account and id::text = target and not archived
    union all
    select tags,collection_id from public.bookmarks
      where source = 'bookmarks' and user_id = account and id::text = target and not archived
  ), tags as (
    select unnest(tags) as name from public.bookmarks where user_id = account and not archived
    union
    select unnest(tags) from public.items where user_id = account and not archived
  )
  select 'tag', t.name, t.name from tags t, current_save s
    where length(trim(t.name)) between 1 and 80
      and not exists (select from unnest(s.tags) x where lower(x) = lower(t.name))
  union all
  select 'collection', c.id::text, c.name from public.collections c, current_save s
    where c.user_id = account and c.id is distinct from s.collection_id
$$;

create function public.ai_suggestion_input(job_id uuid, token uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  job laterbox_ai.jobs;
  content text;
  choices jsonb;
begin
  select * into job from laterbox_ai.jobs where id = job_id and operation = 'suggest';
  if not found or not public.ai_job_current(job_id,token) then return null; end if;
  if job.source_table = 'items' then
    select concat_ws(E'\n',body,filename,(select string_agg(r->>'text',E'\n') from jsonb_array_elements(rows) r),
        case when type in ('image','voice') then public.ai_media_text(job_id,token) end)
      into content from public.items where user_id = job.owner_id and id = job.save_id::uuid and not archived;
  else
    select concat_ws(E'\n',title,notes,meta->>'title',meta->>'description',url)
      into content from public.bookmarks where user_id = job.owner_id and id = job.save_id::bigint and not archived;
  end if;
  select jsonb_agg(o) into choices from (
    select * from laterbox_ai.options_for(job.owner_id,job.source_table,job.save_id)
      order by kind,label limit 100
  ) o;
  return jsonb_build_object('text',left(content,8000),'choices',coalesce(choices,'[]'));
end;
$$;

create function public.finish_ai_suggestions(job_id uuid, token uuid, choices jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job laterbox_ai.jobs;
begin
  select * into job from laterbox_ai.jobs where id = job_id and operation = 'suggest' for update;
  if not found or not public.ai_job_current(job_id,token) then return false; end if;
  insert into laterbox_ai.suggestions(owner_id,job_id,kind,value,label)
    select distinct job.owner_id,job.id,o.kind,o.value,o.label
    from laterbox_ai.options_for(job.owner_id,job.source_table,job.save_id) o
    join jsonb_array_elements(choices) c on c->>'kind' = o.kind and c->>'value' = o.value
    limit 3;
  update laterbox_ai.jobs set state = 'succeeded', lease = null where id = job.id;
  return true;
end;
$$;

create function public.ai_suggestions(source_table text, save_id text, account uuid)
returns table(id uuid,kind text,value text,label text)
language sql stable security definer set search_path = '' as $$
  select s.id,s.kind,s.value,s.label
  from laterbox_ai.jobs j join laterbox_ai.suggestions s on s.job_id = j.id
    join public.profiles p on j.owner_id = p.user_id
    join laterbox_ai.options_for(auth.uid(),$1,$2) o
      on (o.kind,o.value,o.label) = (s.kind,s.value,s.label)
  where j.owner_id = auth.uid() and j.owner_id = $3 and j.source_table = $1 and j.save_id = $2
    and p.ai_processing and p.ai_consent_version = j.consent_version
  order by s.kind,s.label
$$;

-- Lock the source first, matching the save trigger's lock order. An edit
-- removes the old job and proposals, so an outdated confirmation cannot apply.
create function public.resolve_ai_suggestion(source_table text, save_id text, suggestion_id uuid, accept boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  choice record;
begin
  if account is null or accept is null then return false; end if;
  if source_table = 'items' then
    perform 1 from public.items where user_id = account and id = save_id::uuid for update;
  elsif source_table = 'bookmarks' then
    perform 1 from public.bookmarks where user_id = account and id = save_id::bigint for update;
  else return false;
  end if;
  if not found then return false; end if;
  perform 1 from public.profiles where user_id = account and ai_processing for share;
  if not found then return false; end if;
  select * into choice from public.ai_suggestions(source_table,save_id,account) where id = suggestion_id;
  if not found then return false; end if;
  delete from laterbox_ai.suggestions where id = suggestion_id and owner_id = account;
  if not found then return false; end if;
  if not accept then return true; end if;
  if source_table = 'items' then
    update public.items set
      tags = case when choice.kind = 'tag' then array_append(tags,choice.value) else tags end,
      collection_id = case when choice.kind = 'collection' then choice.value::uuid else collection_id end
    where user_id = account and id = save_id::uuid;
  else
    update public.bookmarks set
      tags = case when choice.kind = 'tag' then array_append(tags,choice.value) else tags end,
      collection_id = case when choice.kind = 'collection' then choice.value::uuid else collection_id end
    where user_id = account and id = save_id::bigint;
  end if;
  return found;
end;
$$;

revoke all on function public.ai_suggestion_input(uuid,uuid), public.finish_ai_suggestions(uuid,uuid,jsonb),
  public.ai_suggestions(text,text,uuid), public.resolve_ai_suggestion(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.ai_suggestion_input(uuid,uuid), public.finish_ai_suggestions(uuid,uuid,jsonb) to service_role;
grant execute on function public.ai_suggestions(text,text,uuid), public.resolve_ai_suggestion(text,text,uuid,boolean) to authenticated;
commit;
