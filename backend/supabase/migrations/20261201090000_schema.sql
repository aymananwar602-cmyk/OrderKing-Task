-- Cleaning Plan Manager: tables, constraints and triggers.
-- `app` holds internals. It is not listed in the API schemas, so PostgREST never exposes it.

create schema if not exists app;
grant usage on schema app to authenticated, service_role;

create type public.user_role as enum ('staff', 'admin');
create type public.schedule_frequency as enum ('daily', 'weekdays', 'weekly');

-- ---------------------------------------------------------------- settings

create table public.app_settings (
  id boolean primary key default true check (id),
  -- Windows such as 08:00-10:00 are wall-clock times in this zone.
  timezone text not null default 'Africa/Cairo',
  -- A scan this many minutes before the window opens still counts for it.
  early_scan_minutes int not null default 30 check (early_scan_minutes between 0 and 240)
);
insert into public.app_settings default values;

-- ---------------------------------------------------------------- profiles

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  email text not null,
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now()
);

-- Sign-up metadata is user-controlled, so only the name is read from it. Everyone starts as staff.
create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)), 80),
    new.email
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function app.handle_new_user();

-- The role travels in the JWT as app_metadata.role, which users cannot edit themselves.
create function app.sync_role_claim() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', new.role)
  where id = new.id;
  return new;
end $$;

create trigger on_profile_role_changed after update of role on public.profiles
for each row when (old.role is distinct from new.role)
execute function app.sync_role_claim();

-- ---------------------------------------------------------------- rooms

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  floor int not null check (floor between -5 and 200),
  qr_token uuid not null unique default gen_random_uuid(),
  checklist text[] not null default array['Surfaces wiped', 'Floor cleaned', 'Bins emptied'],
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (floor, name)
);

-- ---------------------------------------------------------------- schedules

create table public.cleaning_schedules (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  assigned_to uuid not null references public.profiles (id) on delete restrict,
  frequency public.schedule_frequency not null,
  weekday smallint check (weekday between 0 and 6), -- 0 = Sunday, weekly schedules only
  window_start time not null,
  window_end time not null,
  is_active boolean not null default true,
  -- Cleanings are expected from this moment on, so a new schedule is never "missed" in the past.
  active_from timestamptz not null default now(),
  deactivated_at timestamptz,
  created_at timestamptz not null default now(),
  constraint window_is_ordered check (window_end > window_start),
  constraint weekday_matches_frequency check ((frequency = 'weekly') = (weekday is not null))
);
create index on public.cleaning_schedules (room_id);
create index on public.cleaning_schedules (assigned_to);

create function app.track_schedule_activity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.is_active and not new.is_active then
    new.deactivated_at := now();
  elsif new.is_active and not old.is_active then
    new.deactivated_at := null;
    new.active_from := now();
  end if;
  return new;
end $$;

create trigger track_schedule_activity before update of is_active on public.cleaning_schedules
for each row execute function app.track_schedule_activity();

-- ---------------------------------------------------------------- scans

create table public.scans (
  id uuid primary key, -- generated on the phone, which is what makes retries safe
  room_id uuid not null references public.rooms (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  scanned_at timestamptz not null,
  synced_at timestamptz not null default now(),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  photo_url text, -- object path in the private bucket, never a public URL
  -- Which planned cleaning this scan fulfils. Null means an extra cleaning.
  schedule_id uuid references public.cleaning_schedules (id) on delete set null,
  scan_date date not null, -- facility-local day, set by the trigger below
  timing text not null default 'extra' check (timing in ('on_time', 'late', 'extra'))
);
-- One planned cleaning can be fulfilled once, whatever the clients do.
create unique index scans_one_per_occurrence on public.scans (schedule_id, scan_date) where schedule_id is not null;
create index on public.scans (user_id, scanned_at desc);
create index on public.scans (room_id, scanned_at desc);
create index on public.scans (scan_date);

create function app.set_scan_date() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.scan_date := (new.scanned_at at time zone (select timezone from public.app_settings))::date;
  return new;
end $$;

create trigger set_scan_date before insert on public.scans
for each row execute function app.set_scan_date();

-- ---------------------------------------------------------------- audit log

create table public.audit_log (
  id bigint primary key, -- gapless, assigned under a lock by the trigger below
  scan_id uuid not null,
  actor_id uuid not null,
  action text not null check (action in ('scan_confirmed', 'photo_attached')),
  payload jsonb not null, -- the facts being vouched for, covered by the hash
  created_at timestamptz not null default now(),
  prev_hash text not null,
  hash text not null unique
);
create index on public.audit_log (scan_id);

create function app.audit_hash(e public.audit_log) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|',
    e.prev_hash, e.id, e.scan_id, e.actor_id, e.action,
    (extract(epoch from e.created_at) * 1000000)::bigint,
    e.payload::text
  ), 'UTF8')), 'hex')
$$;

-- Writers queue on one lock, so every entry sees the true last entry and the chain cannot fork.
create function app.chain_audit_entry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare last_entry public.audit_log;
begin
  perform pg_advisory_xact_lock(hashtext('audit_log_chain'));
  select * into last_entry from public.audit_log order by id desc limit 1;
  new.id := coalesce(last_entry.id, 0) + 1;
  new.prev_hash := coalesce(last_entry.hash, repeat('0', 64));
  new.hash := app.audit_hash(new);
  return new;
end $$;

create trigger chain_audit_entry before insert on public.audit_log
for each row execute function app.chain_audit_entry();

create function app.reject_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end $$;

create trigger audit_log_append_only before update or delete on public.audit_log
for each row execute function app.reject_change();
create trigger audit_log_no_truncate before truncate on public.audit_log
for each statement execute function app.reject_change();

create function app.scan_payload(s public.scans) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'room_id', s.room_id, 'user_id', s.user_id,
    'scanned_at', (extract(epoch from s.scanned_at) * 1000000)::bigint,
    'timing', s.timing, 'checklist', s.checklist
  )
$$;

create function app.audit_scan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (scan_id, actor_id, action, payload, created_at)
    values (new.id, new.user_id, 'scan_confirmed', app.scan_payload(new), new.synced_at);
  elsif old.photo_url is null and new.photo_url is not null then
    insert into public.audit_log (scan_id, actor_id, action, payload)
    values (new.id, new.user_id, 'photo_attached', jsonb_build_object('photo_url', new.photo_url));
  end if;
  return new;
end $$;

create trigger audit_scan after insert or update of photo_url on public.scans
for each row execute function app.audit_scan();

-- ---------------------------------------------------------------- push notifications

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

-- Remembers what was sent, so nobody is notified twice about the same cleaning.
create table public.overdue_notifications (
  schedule_id uuid not null references public.cleaning_schedules (id) on delete cascade,
  due_date date not null,
  sent_at timestamptz not null default now(),
  primary key (schedule_id, due_date)
);

-- ---------------------------------------------------------------- storage and realtime

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scan-photos', 'scan-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.scans;
  end if;
end $$;
