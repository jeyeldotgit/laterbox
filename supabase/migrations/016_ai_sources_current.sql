begin;

-- An edit or deletion between retrieval and response invalidates the entire
-- result, including an answer whose other citations are still accessible.
create function public.ai_sources_current(account uuid, expected_version bigint, refs jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when jsonb_typeof(refs) is distinct from 'array' then false
    when jsonb_array_length(refs) not between 1 and 30 then false
    else exists (
      select 1 from public.profiles p
      where p.user_id = auth.uid() and p.user_id = account
        and p.ai_processing and p.ai_consent_version = expected_version
        and not exists (
          select 1 from jsonb_array_elements(refs) as source(ref)
          where not exists (
            select 1 from laterbox_ai.jobs j
            where j.owner_id = p.user_id and j.consent_version = p.ai_consent_version
              and j.operation = 'embed' and j.state = 'succeeded'
              and j.source_table = source.ref->>'table' and j.save_id = source.ref->>'id'
              and j.revision::text = source.ref->>'revision'
          )
        )
    )
  end
$$;

revoke all on function public.ai_sources_current(uuid,bigint,jsonb) from public, anon;
grant execute on function public.ai_sources_current(uuid,bigint,jsonb) to authenticated;

commit;
