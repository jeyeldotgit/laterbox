begin;

-- No client writes. Only the worker RPCs can lease jobs or publish results.
create schema laterbox_ai;
revoke all on schema laterbox_ai from public, anon, authenticated;
create table laterbox_ai.jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(user_id) on delete cascade,
  consent_version bigint not null,
  source_table text not null check (source_table in ('bookmarks','items')),
  save_id text not null,
  revision uuid not null,
  operation text not null check (operation in ('ocr','transcribe','embed','suggest')),
  state text not null default 'queued' check (state in ('queued','running','succeeded','failed')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  lease uuid,
  unique (owner_id, source_table, save_id, operation),
  unique (owner_id, id)
);
create index ai_ready on laterbox_ai.jobs (available_at) where state in ('queued','running');

-- Use this cascading key for future suggestions and vectors too.
create table laterbox_ai.extractions (
  owner_id uuid not null,
  job_id uuid primary key,
  extracted_text text not null,
  corrected_text text,
  foreign key (owner_id,job_id) references laterbox_ai.jobs(owner_id,id) on delete cascade
);
alter table laterbox_ai.jobs enable row level security;
alter table laterbox_ai.extractions enable row level security;
create policy owner_jobs on laterbox_ai.jobs for select to authenticated using (owner_id = (select auth.uid()));
create policy owner_text on laterbox_ai.extractions for select to authenticated using (owner_id = (select auth.uid()));

create table laterbox_ai.usage (
  owner_id uuid primary key references public.profiles(user_id) on delete cascade,
  day date not null,
  attempts integer not null
);

-- One active revision per save. A source edit removes all previous jobs,
-- invalidating their leases and cascading to any derived rows.
create function laterbox_ai.enqueue(owner uuid, version bigint, source text, key text, kind text)
returns void language sql set search_path = '' as $$
  with current_revision as materialized (select gen_random_uuid() as revision)
  insert into laterbox_ai.jobs(owner_id,consent_version,source_table,save_id,revision,operation)
  select owner, version, source, key, revision, op
  from current_revision, unnest(case kind
    when 'image' then array['ocr']
    when 'voice' then array['transcribe']
    else array['embed','suggest'] end) as op
  on conflict (owner_id,source_table,save_id,operation) do nothing
$$;

create function laterbox_ai.refresh_save() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  profile public.profiles;
  account uuid := coalesce(new.user_id,old.user_id);
begin
  if tg_op = 'UPDATE' and
    (to_jsonb(old) - array['pinned','read','favorite','reminder_at','created_at','url_key'])
    = (to_jsonb(new) - array['pinned','read','favorite','reminder_at','created_at','url_key'])
    then return null;
  end if;
  select * into profile from public.profiles where user_id = account for share;
  if tg_op <> 'INSERT' then
    delete from laterbox_ai.jobs where owner_id = old.user_id
      and source_table = tg_table_name and save_id = old.id::text;
  end if;
  if tg_op <> 'DELETE' and profile.ai_processing and not new.archived then
    begin
      perform laterbox_ai.enqueue(account,profile.ai_consent_version,tg_table_name,
        new.id::text,to_jsonb(new)->>'type');
    exception when others then
      -- A queue failure should not lose a capture. Never log private content.
      raise warning 'AI enqueue failed (%)', sqlstate;
    end;
  end if;
  return null;
end;
$$;
create trigger ai_save after insert or update or delete on public.items
  for each row execute function laterbox_ai.refresh_save();
create trigger ai_save after insert or update or delete on public.bookmarks
  for each row execute function laterbox_ai.refresh_save();

create function laterbox_ai.refresh_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.ai_processing = new.ai_processing then return null; end if;
  if not new.ai_processing then
    delete from laterbox_ai.jobs where owner_id = new.user_id;
  else
    perform laterbox_ai.enqueue(new.user_id,new.ai_consent_version,'items',id::text,type)
      from public.items where user_id = new.user_id and not archived;
    perform laterbox_ai.enqueue(new.user_id,new.ai_consent_version,'bookmarks',id::text,'link')
      from public.bookmarks where user_id = new.user_id and not archived;
  end if;
  return null;
end;
$$;
create trigger ai_consent after insert or update of ai_processing on public.profiles
  for each row execute function laterbox_ai.refresh_consent();

-- The runner only claims operations for which it has a handler. Bound both
-- crashed leases and retries, and count failed attempts toward a daily cap.
create function public.claim_ai_job(operations text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job laterbox_ai.jobs;
  today date := (now() at time zone 'UTC')::date;
begin
  update laterbox_ai.jobs set state = 'failed', lease = null
    where state = 'running' and attempts >= 3 and available_at <= now();
  select j.* into job from laterbox_ai.jobs j
    join public.profiles p on p.user_id = j.owner_id
    left join laterbox_ai.usage u on u.owner_id = j.owner_id and u.day = today
    where p.ai_processing and p.ai_consent_version = j.consent_version
      and j.operation = any(operations) and j.state in ('queued','running')
      and j.available_at <= now() and coalesce(u.attempts,0) < 100
    order by j.available_at, j.id limit 1 for update of j skip locked;
  if not found then return null; end if;
  insert into laterbox_ai.usage as u values (job.owner_id,today,1)
    on conflict (owner_id) do update set day = today,
      attempts = case when u.day = today then u.attempts + 1 else 1 end
    where u.day <> today or u.attempts < 100;
  if not found then return null; end if;
  update laterbox_ai.jobs set state = 'running', attempts = attempts + 1,
    available_at = now() + interval '2 minutes', lease = gen_random_uuid()
    where id = job.id returning * into job;
  return jsonb_build_object('owner',job.owner_id,'lease',job.lease,'id',job.id,
    'operation',job.operation,'state',job.state,'ref',jsonb_build_object(
    'table',job.source_table,'id',job.save_id,'revision',job.revision));
end;
$$;

create function public.ai_job_current(job_id uuid, token uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from laterbox_ai.jobs j join public.profiles p on p.user_id = j.owner_id
    where j.id = job_id and j.lease = token and j.state = 'running' and j.available_at > now()
      and p.ai_processing and p.ai_consent_version = j.consent_version)
$$;

create function public.finish_ai_job(job_id uuid, token uuid, outcome text, result_text text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  job laterbox_ai.jobs;
begin
  select * into job from laterbox_ai.jobs where id = job_id and lease = token for update;
  if not found or not public.ai_job_current(job_id,token) then return false; end if;
  if outcome = 'succeeded' then
    if job.operation not in ('ocr','transcribe') or result_text is null then
      raise exception 'Unsupported job result';
    end if;
    insert into laterbox_ai.extractions(owner_id,job_id,extracted_text)
      values(job.owner_id,job.id,result_text);
  end if;
  update laterbox_ai.jobs set lease = null, state = case
      when outcome = 'retry' and attempts < 3 then 'queued'
      when outcome = 'succeeded' then 'succeeded' else 'failed' end,
    available_at = now() + interval '30 seconds' * attempts
    where id = job_id;
  return true;
end;
$$;
revoke all on function public.claim_ai_job(text[]), public.ai_job_current(uuid,uuid),
  public.finish_ai_job(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.claim_ai_job(text[]), public.ai_job_current(uuid,uuid),
  public.finish_ai_job(uuid,uuid,text,text) to service_role;
commit;
