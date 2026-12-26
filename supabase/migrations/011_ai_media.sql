begin;

-- A downstream job may only read the transcript for its own active revision.
create function public.ai_media_text(job_id uuid, token uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(e.corrected_text, e.extracted_text)
  from laterbox_ai.jobs j
  join laterbox_ai.jobs media using (owner_id, source_table, save_id, revision)
  join laterbox_ai.extractions e on e.job_id = media.id
  where j.id = $1 and public.ai_job_current($1, $2)
$$;

create function laterbox_ai.reindex_media(media laterbox_ai.jobs)
returns void language plpgsql set search_path = '' as $$
begin
  delete from laterbox_ai.jobs where owner_id = media.owner_id
    and source_table = 'items' and save_id = media.save_id and operation in ('embed','suggest');
  insert into laterbox_ai.jobs(owner_id,consent_version,source_table,save_id,revision,operation)
    select media.owner_id,media.consent_version,'items',media.save_id,media.revision,op
    from unnest(array['embed','suggest']) op;
end;
$$;

create function laterbox_ai.index_extraction() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform laterbox_ai.reindex_media(j) from laterbox_ai.jobs j where j.id = new.job_id;
  return null;
end;
$$;
create trigger index_extraction after insert on laterbox_ai.extractions
  for each row execute function laterbox_ai.index_extraction();

-- Catch completed jobs from before the trigger was installed.
select laterbox_ai.reindex_media(j) from laterbox_ai.jobs j
  where j.operation in ('ocr','transcribe') and j.state = 'succeeded';

create function public.ai_media_page(account uuid, after_id text default '')
returns table (id text, asset uuid, revision uuid, state text, text text, "correctedText" text)
language sql stable security definer set search_path = '' as $$
  select j.save_id, i.asset, j.revision, j.state, e.extracted_text, e.corrected_text
  from laterbox_ai.jobs j
  join public.profiles p on p.user_id = j.owner_id
  join public.items i on i.user_id = j.owner_id and i.id::text = j.save_id and not i.archived
  left join laterbox_ai.extractions e on e.job_id = j.id
  where j.owner_id = auth.uid() and j.owner_id = account
    and p.ai_processing and j.consent_version = p.ai_consent_version
    and j.operation in ('ocr','transcribe') and j.save_id > after_id
  order by j.save_id limit 200
$$;

create function public.correct_ai_media(account uuid, item_id uuid, expected_revision uuid, correction text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  media laterbox_ai.jobs;
begin
  if correction is null or length(correction) > 100000 then return false; end if;
  update laterbox_ai.jobs j set revision = gen_random_uuid()
    from public.profiles p where j.owner_id = auth.uid() and j.owner_id = account
      and p.user_id = account and p.ai_processing and p.ai_consent_version = j.consent_version
      and j.operation in ('ocr','transcribe') and j.save_id = item_id::text
      and j.revision = expected_revision and j.state = 'succeeded'
    returning j.* into media;
  if not found then return false; end if;
  update laterbox_ai.extractions set corrected_text = correction where job_id = media.id;
  perform laterbox_ai.reindex_media(media);
  return true;
end;
$$;

-- An organization change must invalidate the old suggestions and vectors
-- without deleting a user's correction or re-uploading unchanged media.
create or replace function laterbox_ai.refresh_save() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  profile public.profiles;
  media laterbox_ai.jobs;
  account uuid := coalesce(new.user_id,old.user_id);
begin
  if tg_op = 'UPDATE' and
    (to_jsonb(old) - array['pinned','read','favorite','reminder_at','created_at','url_key'])
    = (to_jsonb(new) - array['pinned','read','favorite','reminder_at','created_at','url_key'])
    then return null;
  end if;
  select * into profile from public.profiles where user_id = account for share;
  if tg_table_name = 'items' and tg_op = 'UPDATE' and profile.ai_processing and not new.archived then
    if new.type in ('image','voice') and new.asset = old.asset then
      update laterbox_ai.jobs set revision = gen_random_uuid()
        where owner_id = account and source_table = 'items' and save_id = old.id::text
          and operation in ('ocr','transcribe') and state = 'succeeded'
        returning * into media;
      if found then
        perform laterbox_ai.reindex_media(media);
        return null;
      end if;
    end if;
  end if;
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

revoke all on function public.ai_media_text(uuid,uuid) from public, anon, authenticated;
grant execute on function public.ai_media_text(uuid,uuid) to service_role;
revoke all on function public.ai_media_page(uuid,text), public.correct_ai_media(uuid,uuid,uuid,text)
  from public, anon;
grant execute on function public.ai_media_page(uuid,text), public.correct_ai_media(uuid,uuid,uuid,text)
  to authenticated;
commit;
