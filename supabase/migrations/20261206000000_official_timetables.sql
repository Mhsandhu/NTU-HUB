begin;

create table if not exists public.official_timetables (
  program text not null check (program ~ '^[a-z0-9]{2,40}$'),
  batch text not null check (batch ~ '^20[0-9]{2}$'),
  semester smallint not null check (semester between 1 and 8),
  section text not null check (section ~ '^[A-Z0-9-]{1,12}$'),
  label text not null check (char_length(btrim(label)) between 2 and 60),
  image_path text not null unique check (image_path ~ '^[0-9a-f-]{36}/[0-9]+[.]webp$'),
  source_name text not null check (char_length(source_name) between 1 and 255),
  page_number smallint not null check (page_number between 1 and 100),
  updated_at timestamptz not null default now(),
  primary key (program, batch, semester, section)
);

alter table public.official_timetables enable row level security;
revoke all on public.official_timetables from public, anon, authenticated;
grant select, insert, update, delete on public.official_timetables to authenticated;

drop policy if exists "Students can read published timetables" on public.official_timetables;
create policy "Students can read published timetables" on public.official_timetables
  for select to authenticated using (true);

drop policy if exists "Admins manage published timetables" on public.official_timetables;
create policy "Admins manage published timetables" on public.official_timetables
  for all to authenticated using ((select public.is_hub_admin())) with check ((select public.is_hub_admin()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('official-timetables', 'official-timetables', false, 5242880, array['image/webp'])
on conflict (id) do nothing;

drop policy if exists "Students read published timetable images" on storage.objects;
create policy "Students read published timetable images" on storage.objects
  for select to authenticated using (
    bucket_id = 'official-timetables' and (
      (select public.is_hub_admin())
      or exists (select 1 from public.official_timetables as timetable where timetable.image_path = name)
    )
  );

drop policy if exists "Admins stage timetable images" on storage.objects;
create policy "Admins stage timetable images" on storage.objects
  for insert to authenticated with check (bucket_id = 'official-timetables' and (select public.is_hub_admin()));

drop policy if exists "Admins delete unused timetable images" on storage.objects;
create policy "Admins delete unused timetable images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'official-timetables' and (select public.is_hub_admin())
    and not exists (select 1 from public.official_timetables as timetable where timetable.image_path = name)
  );

create or replace function public.publish_official_timetables(pages jsonb)
returns setof text
language plpgsql
set search_path = ''
as $$
declare
  staged public.official_timetables;
  old_path text;
begin
  if public.is_hub_admin() is not true then
    raise exception 'Only admins can publish timetables.' using errcode = '42501';
  end if;
  if jsonb_typeof(pages) is distinct from 'array' then
    raise exception 'Provide timetable pages.' using errcode = '22023';
  end if;
  if jsonb_array_length(pages) not between 1 and 100 then
    raise exception 'Publish between 1 and 100 pages.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(139763, 1);
  for staged in select * from jsonb_populate_recordset(null::public.official_timetables, pages)
  loop
    if not exists (
      select 1 from storage.objects where bucket_id = 'official-timetables' and name = staged.image_path
    ) then
      raise exception 'A timetable image is missing.' using errcode = '22023';
    end if;

    select image_path into old_path from public.official_timetables
      where (program, batch, semester, section) = (staged.program, staged.batch, staged.semester, staged.section);

    insert into public.official_timetables (program, batch, semester, section, label, image_path, source_name, page_number)
    values (staged.program, staged.batch, staged.semester, staged.section, staged.label, staged.image_path, staged.source_name, staged.page_number)
    on conflict (program, batch, semester, section) do update set
      label = excluded.label, image_path = excluded.image_path, source_name = excluded.source_name,
      page_number = excluded.page_number, updated_at = now();

    if old_path is not null and old_path <> staged.image_path then return next old_path; end if;
  end loop;
end;
$$;

revoke all on function public.publish_official_timetables(jsonb) from public, anon, authenticated;
grant execute on function public.publish_official_timetables(jsonb) to authenticated;

commit;
