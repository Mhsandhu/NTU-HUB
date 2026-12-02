begin;

create or replace function public.remove_hub_admin(admin_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text := lower(btrim(admin_email));
begin
  if public.is_hub_owner() is not true then
    raise exception 'Only the hub owner can remove administrators.' using errcode = '42501';
  end if;

  if normalized_email is null or normalized_email = '' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  if normalized_email = lower(auth.jwt() ->> 'email') then
    raise exception 'The hub owner cannot be removed.' using errcode = '42501';
  end if;

  delete from public.hub_admin_grants where email = normalized_email;
  return found;
end;
$$;

revoke all on function public.remove_hub_admin(text) from public, anon, authenticated;
grant execute on function public.remove_hub_admin(text) to authenticated;

commit;
