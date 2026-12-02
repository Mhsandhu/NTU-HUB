create extension if not exists pgcrypto;

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  course_code text not null,
  course_title text not null,
  department_code text not null,
  semester integer not null check (semester between 1 and 8),
  title text not null,
  resource_type text not null check (resource_type in ('Midterm', 'Final', 'Quiz', 'Notes')),
  teacher_name text not null,
  year text not null,
  file_url text not null,
  file_type text not null check (file_type in ('pdf', 'image')),
  contributor_name text not null default 'Anonymous',
  contributor_batch text not null default '',
  contributor_id uuid references auth.users (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.resources
  add column if not exists contributor_id uuid
  references auth.users (id) on delete set null;

create index if not exists resources_course_status_idx
  on public.resources (course_code, status);
create index if not exists resources_department_semester_status_idx
  on public.resources (department_code, semester, status);

create table if not exists public.hub_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.hub_admins enable row level security;

drop policy if exists "Staff can read their own admin access" on public.hub_admins;
create policy "Staff can read their own admin access"
  on public.hub_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

grant select on public.hub_admins to authenticated;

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

create table if not exists public.study_plan_departments (
  code text primary key check (code ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  label text not null check (length(trim(label)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  department_code text not null references public.study_plan_departments (code)
    on update cascade on delete restrict,
  batch text not null check (length(trim(batch)) > 0),
  batch_label text not null check (length(trim(batch_label)) > 0),
  total_credit_hours numeric(6,2) not null check (total_credit_hours >= 0),
  semesters jsonb not null check (jsonb_typeof(semesters) = 'array'),
  internship jsonb not null check (jsonb_typeof(internship) = 'object'),
  source text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_code, batch)
);

alter table public.study_plan_departments
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.study_plans
  add column if not exists total_credit_hours numeric(6,2) not null default 0,
  add column if not exists semesters jsonb not null default '[]'::jsonb,
  add column if not exists internship jsonb not null
    default '{"title":"Industrial Internship","description":"","creditHours":0}'::jsonb,
  add column if not exists source text not null default '',
  add column if not exists is_active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.study_plans
  alter column total_credit_hours type numeric(6,2)
  using total_credit_hours::numeric;

create index if not exists study_plans_department_active_idx
  on public.study_plans (department_code, is_active);

alter table public.study_plan_departments enable row level security;
alter table public.study_plans enable row level security;

drop policy if exists "Signed-in users can read study plan departments"
  on public.study_plan_departments;
create policy "Signed-in users can read study plan departments"
  on public.study_plan_departments for select
  to authenticated
  using (true);

drop policy if exists "Admins can manage study plan departments"
  on public.study_plan_departments;
create policy "Admins can manage study plan departments"
  on public.study_plan_departments for all
  to authenticated
  using ((select public.is_hub_admin()))
  with check ((select public.is_hub_admin()));

drop policy if exists "Signed-in users can read study plans"
  on public.study_plans;
create policy "Signed-in users can read study plans"
  on public.study_plans for select
  to authenticated
  using (true);

drop policy if exists "Admins can manage study plans"
  on public.study_plans;
create policy "Admins can manage study plans"
  on public.study_plans for all
  to authenticated
  using ((select public.is_hub_admin()))
  with check ((select public.is_hub_admin()));

grant select, insert, update, delete
  on public.study_plan_departments, public.study_plans
  to authenticated;
grant select, insert, update, delete
  on public.study_plan_departments, public.study_plans
  to service_role;

insert into public.study_plan_departments (code, label)
values ('bscs', 'BS Computer Science')
on conflict (code) do nothing;

alter table public.resources enable row level security;

drop policy if exists "Anyone can read approved resources" on public.resources;
drop policy if exists "Approved resources are public and admins can read all" on public.resources;
drop policy if exists "Signed-in students can read approved resources and admins can read all" on public.resources;
create policy "Signed-in students can read approved resources and admins can read all"
  on public.resources for select
  to authenticated
  using (
    status = 'approved'
    or (select public.is_hub_admin())
  );

drop policy if exists "Submitters can read their own pending resources" on public.resources;
create policy "Submitters can read their own pending resources"
  on public.resources for select
  to authenticated
  using (
    status = 'pending'
    and contributor_id = (select auth.uid())
  );

drop policy if exists "Anyone can submit pending resources" on public.resources;
drop policy if exists "Signed-in students can submit pending resources" on public.resources;
drop policy if exists "Admins can add pending resources" on public.resources;
drop policy if exists "Authenticated users can submit pending resources" on public.resources;
create policy "Authenticated users can submit pending resources"
  on public.resources for insert
  to authenticated
  with check (
    status = 'pending'
    and contributor_id = (select auth.uid())
  );

drop policy if exists "Admins can moderate resource submissions" on public.resources;
create policy "Admins can moderate resource submissions"
  on public.resources for update
  to authenticated
  using ((select public.is_hub_admin()))
  with check ((select public.is_hub_admin()));

drop policy if exists "Admins can delete resources" on public.resources;
create policy "Admins can delete resources"
  on public.resources for delete
  to authenticated
  using ((select public.is_hub_admin()));

comment on column public.resources.file_url is
  'Storage object path in the private past-papers bucket; not a public URL.';
comment on table public.resources is
  'Authenticated users can submit pending resources tied to their account. Only approved resources are visible to signed-in students; only the configured Hub administrator can moderate records.';

revoke select, insert on public.resources from anon;
grant select, insert on public.resources to authenticated;
grant update, delete on public.resources to authenticated;
grant select, insert, update, delete on public.resources to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'past-papers',
  'past-papers',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

drop policy if exists "Community can upload past papers" on storage.objects;
drop policy if exists "Signed-in students can upload past papers" on storage.objects;
drop policy if exists "Admins can upload past papers" on storage.objects;
drop policy if exists "Authenticated users can upload past papers" on storage.objects;
create policy "Authenticated users can upload past papers"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'past-papers'
  );

drop policy if exists "Approved past papers are readable" on storage.objects;
drop policy if exists "Approved past papers and admins are readable" on storage.objects;
drop policy if exists "Signed-in students can read approved past papers and admins can read all" on storage.objects;
create policy "Signed-in students can read approved past papers and admins can read all"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'past-papers'
    and (
      exists (
        select 1
        from public.resources
        where resources.file_url = storage.objects.name
          and resources.status = 'approved'
      )
      or (select public.is_hub_admin())
    )
  );

drop policy if exists "Admins can delete past-paper files" on storage.objects;
create policy "Admins can delete past-paper files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'past-papers'
    and (select public.is_hub_admin())
  );

-- Optional for legacy submissions; new uploads use the curriculum course identity.
alter table public.resources add column if not exists course_id text;

create table if not exists public.resource_reports (
  resource_id uuid not null references public.resources(id) on delete cascade,
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text not null check (reason in ('Wrong course', 'Unreadable file', 'Incorrect details', 'Other')),
  created_at timestamptz not null default now(),
  resolved boolean not null default false,
  primary key (resource_id, reporter_id)
);

alter table public.resource_reports enable row level security;
revoke all on public.resource_reports from anon, authenticated;
grant insert (resource_id, reason) on public.resource_reports to authenticated;
grant select on public.resource_reports to authenticated;
grant update (resolved) on public.resource_reports to authenticated;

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

drop policy if exists "Admins read resource reports" on public.resource_reports;
create policy "Admins read resource reports" on public.resource_reports
  for select to authenticated using ((select public.is_hub_admin()));

drop policy if exists "Admins resolve resource reports" on public.resource_reports;
create policy "Admins resolve resource reports" on public.resource_reports
  for update to authenticated
  using ((select public.is_hub_admin())) with check ((select public.is_hub_admin()));

alter table public.resources drop constraint if exists resources_file_type_check;
alter table public.resources add constraint resources_file_type_check
  check (file_type in ('pdf', 'image', 'drive', 'zip'));

alter table public.resources drop constraint if exists resources_drive_url_check;
alter table public.resources add constraint resources_drive_url_check
  check (file_type <> 'drive' or (
    length(file_url) <= 2048
    and file_url ~ '^https://drive[.]google[.]com/(file/d/[A-Za-z0-9_-]+(/view)?/?|drive/(u/[0-9]+/)?folders/[A-Za-z0-9_-]+/?|open[?]id=[A-Za-z0-9_-]+(&[^#]*)?)($|[?#])'
    and file_url !~ '[[:space:]]'
  ));

comment on column public.resources.file_url is
  'Storage object path for uploaded files, or a Google Drive sharing URL for drive resources.';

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
  where resource.status = 'approved'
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
grant execute on function public.get_resource_likes(uuid[]) to anon;
grant execute on function public.set_resource_like(uuid, boolean) to authenticated;
