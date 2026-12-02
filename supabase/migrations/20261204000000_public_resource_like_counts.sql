begin;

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
  where resource.status = 'approved'
    and cardinality(resource_ids) <= 1000
    and resource.id = any(resource_ids)
  group by resource.id;
$$;

revoke all on function public.get_resource_likes(uuid[]) from public, anon, authenticated;
grant execute on function public.get_resource_likes(uuid[]) to authenticated, anon;

commit;
