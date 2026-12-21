begin;

alter table public.profiles
  add column avatar text not null default 'classic'
    check (avatar in ('classic','shades','headphones','graduate','coffee','google')),
  add column theme text not null default 'light' check (theme in ('light','dark','system')),
  add column library_view text not null default 'grid' check (library_view in ('grid','list')),
  add column sort_order text not null default 'Newest first'
    check (sort_order in ('Newest first','Oldest first','Alphabetical')),
  add column auto_read boolean not null default false,
  add column default_collection_id uuid,
  add constraint profile_default_collection_owner
    foreign key (user_id, default_collection_id) references public.collections(user_id, id)
    on delete set null (default_collection_id);

-- Serialize interest edits and create optional collections in the same transaction.
create function public.save_profile(nickname text, avatar_name text, topics jsonb, create_groups boolean)
returns public.profiles
language plpgsql security invoker set search_path = ''
as $$
declare
  account public.profiles;
begin
  select * into strict account from public.profiles where user_id = auth.uid() for update;
  if create_groups then
    insert into public.collections (name, icon, color)
      select distinct on (lower(t.name)) t.name, t.icon, t.color
      from jsonb_to_recordset(topics) as t(name text, icon text, color text)
      where not (t.name = any(account.interests))
        and not exists (
          select 1 from public.collections c
          where c.user_id = auth.uid() and lower(c.name) = lower(t.name)
        );
  end if;
  update public.profiles set
    display_name = trim(nickname),
    avatar = avatar_name,
    interests = array(select jsonb_array_elements(topics)->>'name')
  where user_id = auth.uid()
  returning * into account;
  return account;
end;
$$;
revoke all on function public.save_profile(text,text,jsonb,boolean) from public, anon;
grant execute on function public.save_profile(text,text,jsonb,boolean) to authenticated;

commit;
