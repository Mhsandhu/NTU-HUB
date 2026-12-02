begin;

create table if not exists public.resource_likes (
  resource_id uuid not null references public.resources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (resource_id, user_id)
);

create table if not exists public.resource_comments (
  id bigint generated always as identity primary key,
  resource_id uuid not null references public.resources(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) <= 1000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index if not exists resource_comments_resource_order_idx
  on public.resource_comments (resource_id, id desc);

alter table public.resource_likes enable row level security;
alter table public.resource_comments enable row level security;
revoke all on public.resource_likes, public.resource_comments from public, anon, authenticated;
grant select (id, resource_id, body, created_at) on public.resource_comments to authenticated;
grant insert (resource_id, body) on public.resource_comments to authenticated;
grant usage on sequence public.resource_comments_id_seq to authenticated;

drop policy if exists "Read approved resource comments" on public.resource_comments;
create policy "Read approved resource comments" on public.resource_comments
  for select to authenticated using (
    exists (select 1 from public.resources where id = resource_comments.resource_id and status = 'approved')
  );

drop policy if exists "Post approved resource comments" on public.resource_comments;
create policy "Post approved resource comments" on public.resource_comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists (select 1 from public.resources where id = resource_comments.resource_id and status = 'approved')
  );

create or replace function public.get_resource_likes(resource_ids uuid[])
returns table (resource_id uuid, like_count bigint, liked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select resource.id, count(likes.user_id), coalesce(bool_or(likes.user_id = (select auth.uid())), false)
  from public.resources as resource
  left join public.resource_likes as likes on likes.resource_id = resource.id
  where (select auth.uid()) is not null
    and resource.status = 'approved'
    and cardinality(resource_ids) <= 1000
    and resource.id = any(resource_ids)
  group by resource.id;
$$;

create or replace function public.set_resource_like(target_resource_id uuid, should_like boolean)
returns table (resource_id uuid, like_count bigint, liked boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  viewer_id uuid := auth.uid();
begin
  if viewer_id is null or not exists (
    select 1 from public.resources where id = target_resource_id and status = 'approved'
  ) then
    raise exception 'This resource cannot be liked.' using errcode = '42501';
  end if;

  if should_like then
    insert into public.resource_likes (resource_id, user_id)
    values (target_resource_id, viewer_id)
    on conflict on constraint resource_likes_pkey do nothing;
  else
    delete from public.resource_likes as likes
      where likes.resource_id = target_resource_id and likes.user_id = viewer_id;
  end if;

  return query select * from public.get_resource_likes(array[target_resource_id]);
end;
$$;

revoke all on function public.get_resource_likes(uuid[]) from public, anon, authenticated;
revoke all on function public.set_resource_like(uuid, boolean) from public, anon, authenticated;
grant execute on function public.get_resource_likes(uuid[]) to authenticated;
grant execute on function public.set_resource_like(uuid, boolean) to authenticated;

commit;
