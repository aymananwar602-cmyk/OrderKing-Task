-- Business rules that must be atomic or must not depend on the caller's row access.

create function app.is_admin() returns boolean
language sql stable set search_path = '' as $$
  select coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin', false)
$$;

create function app.timezone() returns text
language sql stable security definer set search_path = '' as $$
  select timezone from public.app_settings
$$;

create function app.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone app.timezone())::date
$$;

create function app.require_admin() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not app.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
end $$;

-- Does a schedule ask for a cleaning on this day?
create function app.falls_on(s public.cleaning_schedules, d date) returns boolean
language sql immutable set search_path = '' as $$
  select case s.frequency
    when 'daily' then true
    when 'weekdays' then extract(isodow from d) < 6
    when 'weekly' then extract(dow from d) = s.weekday
  end
$$;

-- Every planned cleaning in a period and what became of it. All due / done / overdue
-- answers in the product come from this one function.
create function app.occurrences(p_from date, p_to date)
returns table (
  schedule_id uuid, room_id uuid, room_name text, floor int, checklist text[],
  assigned_to uuid, assigned_name text, frequency public.schedule_frequency,
  due_date date, window_start_at timestamptz, window_end_at timestamptz,
  scan_id uuid, scanned_at timestamptz, scanned_by uuid, status text
)
language sql stable security definer set search_path = '' as $$
  select s.id, r.id, r.name, r.floor, r.checklist,
         s.assigned_to, p.name, s.frequency,
         d.day, w.start_at, w.end_at,
         sc.id, sc.scanned_at, sc.user_id,
         case
           when sc.id is not null then 'done'
           when now() > w.end_at then 'overdue'
           else 'due'
         end
  from public.cleaning_schedules s
  join public.rooms r on r.id = s.room_id and r.is_active
  join public.profiles p on p.id = s.assigned_to
  cross join lateral (
    select g::date as day from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g
  ) d
  cross join lateral (
    select (d.day + s.window_start) at time zone app.timezone() as start_at,
           (d.day + s.window_end) at time zone app.timezone() as end_at
  ) w
  left join public.scans sc on sc.schedule_id = s.id and sc.scan_date = d.day
  where app.falls_on(s, d.day)
    and (sc.id is not null or (
      w.end_at > s.active_from
      and (s.deactivated_at is null or w.end_at <= s.deactivated_at)
    ))
$$;

-- ---------------------------------------------------------------- confirming a cleaning

-- Idempotent on p_scan_id: a repeated call returns the stored scan and changes nothing.
create function public.confirm_scan(
  p_scan_id uuid, p_qr_token uuid, p_scanned_at timestamptz, p_checklist jsonb default '[]'::jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_scan public.scans;
  v_room public.rooms;
  v_schedule uuid;
  v_timing text := 'extra';
  v_day date;
begin
  if v_user is null then
    raise exception 'Sign in to confirm a cleaning' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('scan:' || p_scan_id::text));
  select * into v_scan from public.scans where id = p_scan_id;
  if found then
    if v_scan.user_id <> v_user then
      raise exception 'This scan ID is already in use' using errcode = 'PT409';
    end if;
    return jsonb_build_object('status', 'duplicate', 'scan_id', v_scan.id);
  end if;

  select * into v_room from public.rooms where qr_token = p_qr_token;
  if not found then
    raise exception 'This QR code is not valid. It may have been replaced.' using errcode = 'PT404';
  end if;
  if not v_room.is_active then
    raise exception 'This room is no longer in use' using errcode = 'PT409';
  end if;
  if p_scanned_at > now() + interval '5 minutes' then
    raise exception 'The scan time is in the future. Check the clock on your phone.' using errcode = 'PT422';
  end if;
  if p_scanned_at < now() - interval '7 days' then
    raise exception 'The scan is older than 7 days and can no longer be accepted' using errcode = 'PT422';
  end if;

  -- One writer per room, so two phones cannot both claim the same planned cleaning.
  perform pg_advisory_xact_lock(hashtext('room:' || v_room.id::text));
  v_day := (p_scanned_at at time zone app.timezone())::date;

  -- Prefer the caller's own schedule, then the window that closes first after the scan.
  select o.schedule_id, case when p_scanned_at <= o.window_end_at then 'on_time' else 'late' end
  into v_schedule, v_timing
  from app.occurrences(v_day, v_day) o
  where o.room_id = v_room.id
    and o.scan_id is null
    and p_scanned_at >= o.window_start_at
        - make_interval(mins => (select early_scan_minutes from public.app_settings))
  order by (o.assigned_to = v_user) desc, (p_scanned_at <= o.window_end_at) desc, o.window_end_at
  limit 1;

  insert into public.scans (id, room_id, user_id, scanned_at, checklist, schedule_id, timing)
  values (p_scan_id, v_room.id, v_user, p_scanned_at, p_checklist, v_schedule, coalesce(v_timing, 'extra'));

  return jsonb_build_object('status', 'created', 'scan_id', p_scan_id);
end $$;

-- Attaches evidence once. A later call keeps the first photo, so proof cannot be swapped.
create function public.attach_scan_photo(p_scan_id uuid, p_path text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  update public.scans set photo_url = p_path where id = p_scan_id and photo_url is null;
  select photo_url into v_path from public.scans where id = p_scan_id;
  return v_path;
end $$;

-- ---------------------------------------------------------------- reads

create function public.my_rooms_today()
returns table (
  schedule_id uuid, room_id uuid, name text, floor int, checklist text[],
  window_start_at timestamptz, window_end_at timestamptz, status text, scanned_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select o.schedule_id, o.room_id, o.room_name, o.floor, o.checklist,
         o.window_start_at, o.window_end_at, o.status, o.scanned_at
  from app.occurrences(app.today(), app.today()) o
  where o.assigned_to = auth.uid()
  order by o.window_start_at, o.floor, o.room_name
$$;

create function public.cleaning_report(p_from date, p_to date)
returns table (
  schedule_id uuid, room_id uuid, room_name text, floor int,
  assigned_to uuid, assigned_name text, frequency public.schedule_frequency,
  due_date date, window_start_at timestamptz, window_end_at timestamptz,
  scan_id uuid, scanned_at timestamptz, status text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_admin();
  return query
    select o.schedule_id, o.room_id, o.room_name, o.floor, o.assigned_to, o.assigned_name, o.frequency,
           o.due_date, o.window_start_at, o.window_end_at, o.scan_id, o.scanned_at,
           case when o.status = 'overdue' and o.due_date < app.today() then 'missed' else o.status end
    from app.occurrences(p_from, p_to) o
    order by o.window_end_at desc, o.room_name;
end $$;

create function public.dashboard_summary() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := app.today();
  v_result jsonb;
begin
  perform app.require_admin();
  with week as materialized (
    select * from app.occurrences(v_today - 6, v_today)
  ), today as (
    select * from week where due_date = v_today
  ), scans_today as (
    select * from public.scans
    where scan_date = v_today
  )
  select jsonb_build_object(
    'date', v_today,
    'timezone', app.timezone(),
    'cleanings_today', (select count(*) from scans_today),
    'planned_today', (select count(*) from today),
    'planned_done_today', (select count(*) from today where status = 'done'),
    'overdue_today', (select count(*) from today where status = 'overdue'),
    'missed_week', (select count(*) from week where status = 'overdue' and due_date < v_today),
    'staff_on_duty', (select count(distinct assigned_to) from today),
    'staff_active_today', (select count(distinct user_id) from scans_today),
    'rooms', (
      select coalesce(jsonb_agg(x order by x.floor desc, x.name), '[]'::jsonb) from (
        select r.id, r.name, r.floor,
          case
            when bool_or(t.status = 'overdue') then 'overdue'
            when bool_or(t.status = 'due') then 'due'
            when bool_or(t.status = 'done') then 'done'
            else 'idle'
          end as status,
          min(t.window_end_at) filter (where t.status <> 'done') as next_deadline,
          (select max(s.scanned_at) from public.scans s where s.room_id = r.id) as last_scanned_at
        from public.rooms r left join today t on t.room_id = r.id
        where r.is_active group by r.id
      ) x
    ),
    'week', (
      select jsonb_agg(jsonb_build_object('date', g::date,
        'done', (select count(*) from week w where w.due_date = g::date and w.status = 'done'),
        'missed', (select count(*) from week w where w.due_date = g::date and w.status = 'overdue')
      ) order by g)
      from generate_series((v_today - 6)::timestamp, v_today::timestamp, interval '1 day') g
    )
  ) into v_result;
  return v_result;
end $$;

-- Recomputes every hash and compares the log with the live scans.
create function public.verify_audit_chain() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e public.audit_log;
  v_prev text := repeat('0', 64);
  v_expected_id bigint := 1;
  v_scan public.scans;
  v_problem text;
  v_count bigint := 0;
begin
  perform app.require_admin();
  for e in select * from public.audit_log order by id loop
    v_count := v_count + 1;
    if e.id <> v_expected_id then v_problem := 'An entry before this one was removed';
    elsif e.prev_hash <> v_prev then v_problem := 'The link to the previous entry is broken';
    elsif e.hash <> app.audit_hash(e) then v_problem := 'The entry was changed after it was written';
    else
      select * into v_scan from public.scans where id = e.scan_id;
      if not found then v_problem := 'The scan this entry vouches for was deleted';
      elsif e.action = 'scan_confirmed' and e.payload <> app.scan_payload(v_scan) then
        v_problem := 'The scan was changed after it was confirmed';
      elsif e.action = 'photo_attached' and e.payload ->> 'photo_url' is distinct from v_scan.photo_url then
        v_problem := 'The photo was changed after it was attached';
      end if;
    end if;
    if v_problem is not null then
      return jsonb_build_object('valid', false, 'checked', v_count, 'broken_at', e.id,
                                'problem', v_problem, 'head', v_prev);
    end if;
    v_prev := e.hash;
    v_expected_id := v_expected_id + 1;
  end loop;

  -- A chain cannot notice its own tail being cut off, but the scans can.
  if exists (select 1 from public.scans s where not exists (
      select 1 from public.audit_log a where a.scan_id = s.id and a.action = 'scan_confirmed')) then
    return jsonb_build_object('valid', false, 'checked', v_count, 'broken_at', null,
                              'problem', 'A scan has no audit entry', 'head', v_prev);
  end if;
  return jsonb_build_object('valid', true, 'checked', v_count, 'broken_at', null, 'problem', null, 'head', v_prev);
end $$;

-- Claims newly overdue cleanings for notification. Safe to call from several servers at once.
create function public.claim_overdue_notifications()
returns table (schedule_id uuid, due_date date, room_name text, floor int, user_id uuid, window_end_at timestamptz)
language sql volatile security definer set search_path = '' as $$
  with claimed as (
    insert into public.overdue_notifications (schedule_id, due_date)
    select o.schedule_id, o.due_date from app.occurrences(app.today(), app.today()) o where o.status = 'overdue'
    on conflict do nothing
    returning overdue_notifications.schedule_id, overdue_notifications.due_date
  )
  select o.schedule_id, o.due_date, o.room_name, o.floor, o.assigned_to, o.window_end_at
  from claimed c join app.occurrences(app.today(), app.today()) o
    on o.schedule_id = c.schedule_id and o.due_date = c.due_date
$$;
