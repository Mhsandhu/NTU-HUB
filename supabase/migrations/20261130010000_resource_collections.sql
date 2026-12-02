begin;

alter table public.resources
  add column if not exists scope text not null default 'course',
  add column if not exists target_batch text;
alter table public.resources alter column semester drop not null;
alter table public.resources drop constraint if exists resources_scope_check;
alter table public.resources add constraint resources_scope_check check (
  (scope = 'course' and semester is not null and target_batch is null)
  or (
    scope in ('semester', 'batch')
    and target_batch is not null and btrim(target_batch) <> ''
    and btrim(department_code) <> ''
    and course_id is null and course_code = ''
    and ((scope = 'semester' and semester is not null) or (scope = 'batch' and semester is null))
  )
);

alter table public.resources drop constraint if exists resources_resource_type_check;
alter table public.resources add constraint resources_resource_type_check
  check (resource_type in ('Midterm', 'Final', 'Quiz', 'Notes', 'Past Papers', 'Mixed Materials'));

alter table public.resources drop constraint if exists resources_file_type_check;
alter table public.resources add constraint resources_file_type_check
  check (file_type in ('pdf', 'image', 'drive', 'zip'));

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'application/zip']
where id = 'past-papers';

commit;
