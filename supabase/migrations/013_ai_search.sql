begin;

create schema if not exists extensions;
create extension if not exists vector with schema extensions;
set local search_path = pg_catalog, extensions, public;

-- Each passage lives exactly as long as the job for its source revision.
create table laterbox_ai.passages (
  owner_id uuid not null,
  job_id uuid not null,
  position integer not null,
  excerpt text not null check (length(excerpt) between 1 and 480),
  embedding vector(384) not null,
  primary key (owner_id,job_id,position),
  foreign key (owner_id,job_id) references laterbox_ai.jobs(owner_id,id) on delete cascade
);
alter table laterbox_ai.passages enable row level security;
create policy owner_passages on laterbox_ai.passages for select to authenticated
  using (owner_id = (select auth.uid()));

create function public.finish_embed_job(job_id uuid, token uuid, passages jsonb)
returns boolean language plpgsql security definer set search_path = pg_catalog, extensions, public as $$
declare
  job laterbox_ai.jobs;
begin
  select * into job from laterbox_ai.jobs where id = job_id and lease = token
    and operation = 'embed' for update;
  if not found or not public.ai_job_current(job_id,token) then return false; end if;
  if jsonb_typeof(passages) is distinct from 'array' or jsonb_array_length(passages) > 64 then
    raise exception 'Invalid passage batch';
  end if;
  insert into laterbox_ai.passages(owner_id,job_id,position,excerpt,embedding)
    select job.owner_id, job.id, ordinality, entry->>'excerpt', (entry->>'embedding')::vector(384)
    from jsonb_array_elements(passages) with ordinality as batch(entry,ordinality);
  update laterbox_ai.jobs set state = 'succeeded', lease = null where id = job.id;
  return true;
end;
$$;

-- Rank within the caller's active section before limiting. Exact cosine
-- distance over an owner's passages avoids approximate cross-account recall loss.
create function public.ai_search(query_embedding jsonb, section text, collection_key uuid, item_filter text)
returns table(ref jsonb, title text, excerpt text, score double precision)
language sql stable security definer set search_path = pg_catalog, extensions, public as $$
  with active as (
    select b.id::text as save_id, 'bookmarks' as source_table, 'link' as kind,
      b.collection_id, b.favorite, b.read, coalesce(nullif(b.title,''),b.meta->>'title',b.url) as title
    from public.bookmarks b where b.user_id = auth.uid() and not b.archived
    union all
    select i.id::text, 'items', i.type, i.collection_id, i.favorite, null::boolean,
      coalesce(i.filename,nullif(left(i.body,100),''),i.rows->0->>'text',i.type)
    from public.items i where i.user_id = auth.uid() and not i.archived
  ), ranked as (
    select distinct on (j.id)
      jsonb_build_object('table',j.source_table,'id',j.save_id,'revision',j.revision) as ref,
      a.title, p.excerpt, 1 - (p.embedding <=> query_embedding::text::vector(384)) as score
    from active a join laterbox_ai.jobs j using(source_table,save_id)
    join laterbox_ai.passages p on p.job_id = j.id and p.owner_id = j.owner_id
    join public.profiles u on u.user_id = j.owner_id and u.ai_processing
      and u.ai_consent_version = j.consent_version
    where j.owner_id = auth.uid() and j.operation = 'embed' and j.state = 'succeeded'
      and (section = 'box' or (section = 'favorites' and a.favorite)
        or (section = 'collection' and a.collection_id = collection_key))
      and (item_filter = 'All' or item_filter = a.kind
        or (item_filter = 'Read' and a.read) or (item_filter = 'Unread' and not a.read))
    order by j.id, score desc, p.position
  )
  select * from ranked where score between 0.35 and 1.000001 order by score desc limit 30
$$;

revoke all on function public.finish_embed_job(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.finish_embed_job(uuid,uuid,jsonb) to service_role;
revoke all on function public.ai_search(jsonb,text,uuid,text) from public, anon;
grant execute on function public.ai_search(jsonb,text,uuid,text) to authenticated;

commit;
