begin;

create table if not exists public.resource_approval_emails (
  resource_id uuid primary key references public.resources(id) on delete cascade,
  claim_until timestamptz not null default '-infinity',
  finished_at timestamptz,
  sent boolean not null default false
);

alter table public.resource_approval_emails enable row level security;
revoke all on public.resource_approval_emails from public, anon, authenticated;
grant select on public.resource_approval_emails to authenticated;
grant select, update on public.resource_approval_emails to service_role;

drop policy if exists "Admins can read approval email status" on public.resource_approval_emails;
create policy "Admins can read approval email status" on public.resource_approval_emails
  for select to authenticated using ((select public.is_hub_admin()));

create or replace function public.queue_resource_approval_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.resource_approval_emails (resource_id) values (new.id)
  on conflict (resource_id) do nothing;
  return new;
end;
$$;

revoke all on function public.queue_resource_approval_email() from public, anon, authenticated;
drop trigger if exists queue_resource_approval_email on public.resources;
create trigger queue_resource_approval_email
  after update of status on public.resources
  for each row when (old.status is distinct from 'approved' and new.status = 'approved' and new.contributor_id is not null)
  execute function public.queue_resource_approval_email();

commit;
