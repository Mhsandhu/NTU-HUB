begin;

create table if not exists public.hub_admin_grants (
  email text primary key,
  added_at timestamptz not null default now()
);

alter table public.hub_admin_grants enable row level security;
revoke all on public.hub_admin_grants from public, anon, authenticated;
grant select on public.hub_admin_grants to authenticated;

create or replace function public.is_hub_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(coalesce((select auth.jwt() ->> 'email'), '')) = 'mhsandhu65@gmail.com'
    and exists (select 1 from public.hub_admins where user_id = (select auth.uid()));
$$;

create or replace function public.is_hub_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_hub_owner() or exists (
    select 1
    from public.hub_admin_grants as grant_row
    join auth.users as account on account.id = (select auth.uid())
      and lower(account.email) = grant_row.email
    join auth.identities as identity on identity.user_id = account.id
      and identity.provider = 'google'
      and lower(identity.identity_data ->> 'email') = grant_row.email
      and identity.identity_data ->> 'email_verified' = 'true'
    where grant_row.email = lower((select auth.jwt() ->> 'email'))
      and account.email_confirmed_at is not null
  );
$$;

drop policy if exists "Owner can list admin grants" on public.hub_admin_grants;
create policy "Owner can list admin grants" on public.hub_admin_grants
  for select to authenticated using ((select public.is_hub_owner()));

create or replace function public.add_hub_admin(admin_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text := lower(btrim(admin_email));
begin
  if not public.is_hub_owner() then
    raise exception 'Only the hub owner can add administrators.' using errcode = '42501';
  end if;

  if normalized_email is null or length(normalized_email) > 254
     or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@.]+([.][^[:space:]@.]+)+$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;

  if normalized_email = 'mhsandhu65@gmail.com' then
    return false;
  end if;

  insert into public.hub_admin_grants (email) values (normalized_email)
  on conflict (email) do nothing;
  return found;
end;
$$;

revoke all on function public.is_hub_owner() from public, anon, authenticated;
revoke all on function public.is_hub_admin() from public, anon, authenticated;
revoke all on function public.add_hub_admin(text) from public, anon, authenticated;
grant execute on function public.is_hub_owner() to authenticated;
grant execute on function public.is_hub_admin() to authenticated;
grant execute on function public.add_hub_admin(text) to authenticated;

commit;
