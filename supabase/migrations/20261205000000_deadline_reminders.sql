begin;

create table if not exists public.student_deadlines (
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null check (kind in ('Assignment', 'Quiz', 'Exam', 'Other')),
  due_date date not null,
  done boolean not null default false,
  semester_key text check (char_length(semester_key) <= 160),
  reminders boolean not null default true,
  primary key (student_id, id)
);

create index if not exists student_deadlines_reminder_date_idx
  on public.student_deadlines (due_date) where reminders and not done;

create table if not exists public.deadline_push_devices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null
);

create index if not exists deadline_push_devices_student_idx on public.deadline_push_devices (student_id);

create table if not exists public.deadline_deliveries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  deadline_id uuid not null,
  due_date date not null,
  destination text not null,
  title text not null,
  attempts integer not null default 0,
  retry_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (student_id, deadline_id) references public.student_deadlines(student_id, id) on delete cascade,
  unique (student_id, deadline_id, due_date, destination)
);

create index if not exists deadline_deliveries_pending_idx
  on public.deadline_deliveries (due_date, retry_at) where finished_at is null;

alter table public.student_deadlines enable row level security;
alter table public.deadline_push_devices enable row level security;
alter table public.deadline_deliveries enable row level security;

revoke all on public.student_deadlines, public.deadline_push_devices, public.deadline_deliveries from public, anon, authenticated;
grant select, insert, update, delete on public.student_deadlines to authenticated;
grant select, insert, update, delete on public.student_deadlines, public.deadline_push_devices, public.deadline_deliveries to service_role;

drop policy if exists "Students manage their own deadlines" on public.student_deadlines;
create policy "Students manage their own deadlines" on public.student_deadlines
  for all to authenticated using (student_id = (select auth.uid())) with check (student_id = (select auth.uid()));

create or replace function public.claim_deadline_deliveries(email_enabled boolean, push_enabled boolean)
returns table (
  delivery_id uuid, delivery_attempt integer, deadline_title text, deadline_date date,
  recipient text, device_id uuid, endpoint text, p256dh text, auth_key text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  local_time timestamp := now() at time zone 'Asia/Karachi';
begin
  if local_time::time < time '09:00' then
    return;
  end if;

  insert into public.deadline_deliveries (student_id, deadline_id, due_date, destination, title)
  select deadline.student_id, deadline.id, deadline.due_date, target.destination, deadline.title
  from public.student_deadlines as deadline
  cross join lateral (
    select 'email' as destination
    where email_enabled and exists (
      select 1 from auth.users as student where student.id = deadline.student_id
        and student.email_confirmed_at is not null and student.email is not null
    )
    union all
    select device.id::text from public.deadline_push_devices as device
    where push_enabled and device.student_id = deadline.student_id
  ) as target
  where deadline.due_date = local_time::date and deadline.reminders and not deadline.done
    and not exists (
      select 1 from public.deadline_deliveries as delivery
      where delivery.student_id = deadline.student_id and delivery.deadline_id = deadline.id
        and delivery.due_date = deadline.due_date and delivery.destination = target.destination
    )
  limit 200
  on conflict (student_id, deadline_id, due_date, destination) do nothing;

  return query
  with eligible as (
    select delivery.id, student.email, device.id as device_id, device.endpoint, device.p256dh, device.auth_key
    from public.deadline_deliveries as delivery
    join public.student_deadlines as deadline on deadline.id = delivery.deadline_id
      and deadline.student_id = delivery.student_id and deadline.due_date = delivery.due_date
    join auth.users as student on student.id = delivery.student_id
    left join public.deadline_push_devices as device on device.id::text = delivery.destination and device.student_id = delivery.student_id
    where delivery.due_date = local_time::date and deadline.reminders and not deadline.done
      and delivery.finished_at is null and delivery.attempts < 5 and delivery.retry_at <= now()
      and ((delivery.destination = 'email' and email_enabled and student.email_confirmed_at is not null and student.email is not null)
        or (device.id is not null and push_enabled))
    order by delivery.retry_at, delivery.id
    limit 40
    for update of delivery skip locked
  )
  update public.deadline_deliveries as delivery
  set attempts = delivery.attempts + 1, retry_at = now() + interval '10 minutes'
  from eligible
  where delivery.id = eligible.id
  returning delivery.id, delivery.attempts, delivery.title, delivery.due_date,
    case when eligible.device_id is null then eligible.email::text end,
    eligible.device_id, eligible.endpoint, eligible.p256dh, eligible.auth_key;
end;
$$;

revoke all on function public.claim_deadline_deliveries(boolean, boolean) from public, anon, authenticated;
grant execute on function public.claim_deadline_deliveries(boolean, boolean) to service_role;

commit;
