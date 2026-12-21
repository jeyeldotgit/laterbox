begin;

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  interests text[] not null default '{}' check (cardinality(interests) <= 10),
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 5),
  onboarding_completed_at timestamptz,
  extension_reminder boolean not null default false
);

-- Existing libraries go directly to My Box.
insert into public.profiles (user_id, onboarding_step, onboarding_completed_at)
select user_id, 5, now() from (
  select user_id from public.bookmarks union select user_id from public.collections
) existing;

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
create policy "Owners manage their profile" on public.profiles
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Serialize advances from different devices. Replaying a completed step is harmless.
create function public.advance_onboarding(
  expected_step integer, nickname text, choices jsonb,
  link_url text default null, preview jsonb default null, remind boolean default false
) returns public.profiles
language plpgsql security invoker set search_path = ''
as $$
declare
  profile public.profiles;
begin
  insert into public.profiles (user_id) values (auth.uid()) on conflict do nothing;
  select * into strict profile from public.profiles where user_id = auth.uid() for update;
  if profile.onboarding_completed_at is not null or profile.onboarding_step <> expected_step then
    return profile;
  end if;

  if expected_step = 2 then
    insert into public.collections (name, icon, color)
      select c.name, c.icon, c.color
      from jsonb_to_recordset(choices) as c(name text, icon text, color text)
      where not exists (
        select 1 from public.collections existing
        where existing.user_id = auth.uid() and lower(existing.name) = lower(c.name)
      );
    profile.interests := array(select jsonb_array_elements(choices)->>'name');
  elsif expected_step = 3 and link_url is not null then
    insert into public.bookmarks (url, meta) values (link_url, preview)
      on conflict (user_id, url_key) do nothing;
  end if;

  update public.profiles set
    display_name = case when expected_step = 1 then trim(nickname) else profile.display_name end,
    interests = profile.interests,
    onboarding_step = expected_step + 1,
    onboarding_completed_at = case when expected_step = 4 then now() end,
    extension_reminder = expected_step = 4 and remind
  where user_id = auth.uid()
  returning * into profile;
  return profile;
end;
$$;

revoke all on function public.advance_onboarding(integer,text,jsonb,text,jsonb,boolean) from public, anon;
grant execute on function public.advance_onboarding(integer,text,jsonb,text,jsonb,boolean) to authenticated;
commit;
