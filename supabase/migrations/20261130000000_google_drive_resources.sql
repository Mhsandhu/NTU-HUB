begin;

alter table public.resources drop constraint if exists resources_file_type_check;
alter table public.resources add constraint resources_file_type_check
  check (file_type in ('pdf', 'image', 'drive'));

alter table public.resources drop constraint if exists resources_drive_url_check;
alter table public.resources add constraint resources_drive_url_check
  check (file_type <> 'drive' or (
    length(file_url) <= 2048
    and file_url ~ '^https://drive[.]google[.]com/(file/d/[A-Za-z0-9_-]+(/view)?/?|drive/(u/[0-9]+/)?folders/[A-Za-z0-9_-]+/?|open[?]id=[A-Za-z0-9_-]+(&[^#]*)?)($|[?#])'
    and file_url !~ '[[:space:]]'
  ));

comment on column public.resources.file_url is
  'Storage object path for uploaded files, or a Google Drive sharing URL for drive resources.';

commit;
