begin;

-- Use the current save's mean embedding so opening details needs neither
-- a provider call nor a pairwise comparison of every passage in both saves.
create function public.ai_related(account uuid, source_table text, save_id text)
returns table(ref jsonb, title text, excerpt text, score double precision)
language sql stable security definer set search_path = pg_catalog, extensions, public as $$
  with source as (
    select avg(p.embedding)::text::jsonb as query_embedding,
      array_agg(lower(trim(p.excerpt))) as excerpts
    from laterbox_ai.jobs j
    join laterbox_ai.passages p on p.owner_id = j.owner_id and p.job_id = j.id
    join public.profiles u on u.user_id = j.owner_id and u.ai_processing
      and u.ai_consent_version = j.consent_version
    where j.owner_id = auth.uid() and j.owner_id = $1
      and j.source_table = $2 and j.save_id = $3
      and j.operation = 'embed' and j.state = 'succeeded'
    having count(*) > 0
  ), candidates as (
    -- ai_search already returns one passage per active save. Collapse
    -- copied excerpts across saves as well, keeping the stronger match.
    select distinct on (lower(trim(hit.excerpt))) hit.*
    from source s
    cross join lateral public.ai_search(s.query_embedding, 'box', null, 'All') hit
    where (hit.ref->>'table', hit.ref->>'id') <> ($2, $3)
      and lower(trim(hit.excerpt)) <> all(s.excerpts)
      and hit.score >= 0.45
    order by lower(trim(hit.excerpt)), hit.score desc, hit.ref
  )
  select * from candidates order by score desc, ref limit 3
$$;

revoke all on function public.ai_related(uuid,text,text) from public, anon;
grant execute on function public.ai_related(uuid,text,text) to authenticated;

commit;
