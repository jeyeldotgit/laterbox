begin;

-- A short question can score below the semantic cutoff even when its key
-- words occur verbatim. Search the same private, revision-bound passages.
create function public.ai_answer_passages(terms text[])
returns table(ref jsonb, title text, excerpt text, score double precision)
language sql stable security definer set search_path = pg_catalog as $$
  with query as (
    select plainto_tsquery('simple', array_to_string(terms, ' ')) as words
    where cardinality(terms) between 1 and 16 and length(array_to_string(terms,' ')) <= 512
  )
  select jsonb_build_object('table',j.source_table,'id',j.save_id,'revision',j.revision),
    coalesce(i.filename, nullif(left(i.body,100),''), i.rows->0->>'text', i.type,
      nullif(b.title,''), b.meta->>'title', b.url),
    p.excerpt, 1::double precision
  from laterbox_ai.passages p
  join laterbox_ai.jobs j on j.id = p.job_id and j.owner_id = p.owner_id
  join public.profiles u on u.user_id = j.owner_id and u.ai_processing
    and u.ai_consent_version = j.consent_version
  left join public.items i on j.source_table = 'items' and i.id::text = j.save_id
    and i.user_id = j.owner_id and not i.archived
  left join public.bookmarks b on j.source_table = 'bookmarks' and b.id::text = j.save_id
    and b.user_id = j.owner_id and not b.archived
  cross join query q
  where p.owner_id = auth.uid() and (i.id is not null or b.id is not null)
    and j.operation = 'embed' and j.state = 'succeeded'
    and to_tsvector('simple',p.excerpt) @@ q.words
  order by ts_rank_cd(to_tsvector('simple',p.excerpt),q.words) desc, j.id, p.position
  limit 30
$$;

revoke all on function public.ai_answer_passages(text[]) from public, anon;
grant execute on function public.ai_answer_passages(text[]) to authenticated;

commit;
