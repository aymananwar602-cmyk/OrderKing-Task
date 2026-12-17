-- Row level security and grants. The API checks roles too; these rules hold even when
-- someone calls the Supabase REST endpoint directly with their own token.

alter table public.app_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.cleaning_schedules enable row level security;
alter table public.scans enable row level security;
alter table public.audit_log enable row level security;
alter table public.push_tokens enable row level security;
alter table public.overdue_notifications enable row level security;

-- Start from nothing, then grant exactly what is used.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema app from public;
grant execute on function app.is_admin() to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to service_role;
revoke update, delete, truncate on public.audit_log from service_role;
grant execute on all functions in schema public to service_role;

grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
-- qr_token is left out on purpose: a cleaner who could read it could "scan" from home.
grant select (id, name, floor, checklist, is_active, created_at) on public.rooms to authenticated;
grant select, insert, update on public.cleaning_schedules to authenticated;
grant select on public.scans, public.audit_log to authenticated;

grant execute on function
  public.confirm_scan(uuid, uuid, timestamptz, jsonb),
  public.my_rooms_today(),
  public.cleaning_report(date, date),
  public.dashboard_summary(),
  public.verify_audit_chain()
to authenticated;

create policy "Read own profile, admins read all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select app.is_admin()));
create policy "Rename yourself" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Staff read rooms they clean, admins read all" on public.rooms for select to authenticated
  using (
    (select app.is_admin())
    or exists (select 1 from public.cleaning_schedules s where s.room_id = rooms.id and s.assigned_to = (select auth.uid()))
    or exists (select 1 from public.scans c where c.room_id = rooms.id and c.user_id = (select auth.uid()))
  );

create policy "Staff read their schedules, admins read all" on public.cleaning_schedules for select to authenticated
  using (assigned_to = (select auth.uid()) or (select app.is_admin()));
create policy "Admins add schedules" on public.cleaning_schedules for insert to authenticated
  with check ((select app.is_admin()));
create policy "Admins change schedules" on public.cleaning_schedules for update to authenticated
  using ((select app.is_admin())) with check ((select app.is_admin()));

-- No insert or update policy: scans are only written through confirm_scan().
create policy "Staff read their scans, admins read all" on public.scans for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_admin()));

create policy "Admins read the audit log" on public.audit_log for select to authenticated
  using ((select app.is_admin()));
-- app_settings, push_tokens and overdue_notifications have no policies: backend only.
