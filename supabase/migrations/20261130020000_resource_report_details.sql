begin;

alter table public.resource_reports
  add column if not exists details text not null default '';

alter table public.resource_reports drop constraint if exists resource_reports_details_length_check;
alter table public.resource_reports add constraint resource_reports_details_length_check
  check (char_length(details) <= 1000);

grant insert (details) on public.resource_reports to authenticated;

drop policy if exists "Students report approved resources" on public.resource_reports;
create policy "Students report approved resources" on public.resource_reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and not resolved
    and (reason <> 'Other' or details ~ '[^[:space:]]')
    and exists (
      select 1 from public.resources
      where resources.id = resource_reports.resource_id and resources.status = 'approved'
    )
  );

commit;
