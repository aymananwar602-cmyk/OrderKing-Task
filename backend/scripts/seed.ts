/**
 * Fills an empty database with two floors, twelve rooms, their schedules and a week of scans,
 * including one missed cleaning. Run it once after `npm run db:reset`.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { env } from '../src/config/env.js';
import { throwIfError, unwrap } from '../src/lib/errors.js';
import { createAuthClient, createUserDb, serviceDb } from '../src/lib/supabase.js';
import type { Frequency, ReportRow, ScanRow } from '../src/types/database.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const seed = z
  .object({ SEED_ADMIN_EMAIL: z.email(), SEED_STAFF_EMAIL: z.email(), SEED_PASSWORD: z.string().min(8) })
  .parse(process.env);

// Invented people and scans have no place in a database that real people use.
if (new URL(env.SUPABASE_URL).hostname.endsWith('.supabase.co')) {
  console.error('This is a hosted project. Test data is only for a local Supabase.');
  process.exit(1);
}

const PEOPLE = [
  { key: 'admin', name: 'Nadia Farouk', email: seed.SEED_ADMIN_EMAIL, role: 'admin' },
  { key: 'mona', name: 'Mona Saleh', email: seed.SEED_STAFF_EMAIL, role: 'staff' },
  { key: 'karim', name: 'Karim Adel', email: 'karim@cleanplan.test', role: 'staff' },
  { key: 'huda', name: 'Huda Mansour', email: 'huda@cleanplan.test', role: 'staff' },
  { key: 'tarek', name: 'Tarek Nabil', email: 'tarek@cleanplan.test', role: 'staff' },
] as const;

type Person = (typeof PEOPLE)[number]['key'];
type Plan = [person: Person, frequency: Frequency, start: string, end: string, weekday?: number];

const WASHROOM = ['Toilets and sinks disinfected', 'Soap and paper refilled', 'Floor mopped', 'Bins emptied'];
const KITCHEN = ['Counters degreased', 'Sink and taps descaled', 'Fridge handles wiped', 'Floor mopped'];
const OFFICE = ['Desks wiped', 'Floor vacuumed', 'Bins emptied'];

const ROOMS: { name: string; floor: number; checklist: string[]; plans: Plan[] }[] = [
  { name: 'Reception', floor: 1, checklist: ['Desk and phone wiped', 'Glass doors cleaned', 'Floor mopped'], plans: [['mona', 'daily', '07:00', '09:00']] },
  { name: 'Washroom 1A', floor: 1, checklist: WASHROOM, plans: [['mona', 'daily', '08:00', '10:00'], ['mona', 'daily', '16:00', '18:00']] },
  { name: 'Washroom 1B', floor: 1, checklist: WASHROOM, plans: [['karim', 'daily', '08:00', '10:00']] },
  { name: 'Kitchen', floor: 1, checklist: KITCHEN, plans: [['mona', 'daily', '14:00', '20:00']] },
  { name: 'Canteen', floor: 1, checklist: ['Tables wiped', 'Chairs aligned', 'Floor mopped', 'Bins emptied'], plans: [['karim', 'daily', '15:00', '17:00']] },
  { name: 'Storage', floor: 1, checklist: ['Floor swept', 'Shelves dusted'], plans: [['karim', 'weekly', '10:00', '13:00', 1]] },
  { name: 'Office 201', floor: 2, checklist: OFFICE, plans: [['huda', 'weekdays', '06:30', '08:30']] },
  { name: 'Office 202', floor: 2, checklist: OFFICE, plans: [['huda', 'weekdays', '07:00', '09:00']] },
  { name: 'Meeting room Nile', floor: 2, checklist: ['Table wiped', 'Whiteboard cleaned', 'Glass wall cleaned'], plans: [['mona', 'daily', '11:00', '15:00']] },
  { name: 'Meeting room Delta', floor: 2, checklist: ['Table wiped', 'Whiteboard cleaned', 'Floor vacuumed'], plans: [['tarek', 'daily', '11:00', '13:00']] },
  { name: 'Washroom 2A', floor: 2, checklist: WASHROOM, plans: [['tarek', 'daily', '09:00', '11:00'], ['tarek', 'daily', '17:00', '19:00']] },
  { name: 'Server room', floor: 2, checklist: ['Floor vacuumed', 'Air filters checked'], plans: [['tarek', 'daily', '18:00', '23:00']] },
];

/** The one cleaning of the past week that did not happen. */
const MISSED = { room: 'Meeting room Delta', daysAgo: 2 };

const existing = await serviceDb.from('rooms').select('id', { count: 'exact', head: true });
throwIfError(existing.error);
if (existing.count) {
  if (process.argv.includes('--if-empty')) {
    console.log('The database already has rooms, so nothing was added.');
    process.exit(0);
  }
  console.error('This database already has rooms. Run `npm run db:reset` first, then seed again.');
  process.exit(1);
}

// People
const ids = new Map<Person, string>();
for (const person of PEOPLE) {
  const { data, error } = await serviceDb.auth.admin.createUser({
    email: person.email,
    password: seed.SEED_PASSWORD,
    email_confirm: true,
    user_metadata: { name: person.name },
  });
  if (error) throw error;
  ids.set(person.key, data.user.id);
  if (person.role === 'admin') {
    const promoted = await serviceDb.from('profiles').update({ role: 'admin' }).eq('id', data.user.id);
    throwIfError(promoted.error);
  }
}
const idOf = (person: Person) => ids.get(person) as string;

// Rooms and schedules, active since a little over a week ago
const rooms = unwrap(
  await serviceDb
    .from('rooms')
    .insert(ROOMS.map(({ name, floor, checklist }) => ({ name, floor, checklist })))
    .select('id, name, checklist'),
);
const activeFrom = new Date(Date.now() - 8 * DAY).toISOString();
const schedules = ROOMS.flatMap((room) =>
  room.plans.map(([person, frequency, window_start, window_end, weekday]) => ({
    room_id: rooms.find((row) => row.name === room.name)?.id as string,
    assigned_to: idOf(person),
    frequency,
    weekday: weekday ?? null,
    window_start,
    window_end,
    active_from: activeFrom,
  })),
);
throwIfError((await serviceDb.from('cleaning_schedules').insert(schedules)).error);

// Scans. The database works out which cleanings were planned, so the seed cannot disagree with it.
const login = await createAuthClient().auth.signInWithPassword({
  email: seed.SEED_ADMIN_EMAIL,
  password: seed.SEED_PASSWORD,
});
if (login.error) throw login.error;
const admin = createUserDb(login.data.session.access_token);
const today = unwrap(await admin.rpc('dashboard_summary')).date;
const daysBefore = (days: number) => new Date(Date.parse(today) - days * DAY).toISOString().slice(0, 10);
const planned = unwrap(await admin.rpc('cleaning_report', { p_from: daysBefore(7), p_to: today }));

const now = Date.now();
const openToday = planned.filter((item) => item.due_date === today && Date.parse(item.window_end_at) < now);
const overdueToday = openToday.at(0); // leave the latest closed window of today overdue

function toScan(item: ReportRow, index: number): (Partial<ScanRow> & { scanned_at: string; synced_at: string }) | null {
  if (item.room_name === MISSED.room && item.due_date === daysBefore(MISSED.daysAgo)) return null;
  if (item.due_date === today && (item === overdueToday || Date.parse(item.window_end_at) > now)) return null;

  const start = Date.parse(item.window_start_at);
  const end = Date.parse(item.window_end_at);
  const late = index % 17 === 5 && item.due_date !== today;
  const scannedAt = late ? end + 25 * MINUTE : start + (0.15 + ((index * 37) % 70) / 100) * (end - start);
  const wasOffline = index % 9 === 4;
  const checklist = rooms.find((room) => room.id === item.room_id)?.checklist ?? [];
  return {
    id: randomUUID(),
    room_id: item.room_id,
    user_id: item.assigned_to,
    scanned_at: new Date(scannedAt).toISOString(),
    synced_at: new Date(Math.min(scannedAt + (wasOffline ? 38 * MINUTE : 2_000), now)).toISOString(),
    schedule_id: item.schedule_id,
    timing: late ? 'late' : 'on_time',
    checklist: checklist.map((label, i) => ({ label, done: !(index % 11 === 3 && i === checklist.length - 1) })),
  };
}

const scans = planned
  .map(toScan)
  .filter((scan) => scan !== null)
  .sort((a, b) => Date.parse(a.synced_at) - Date.parse(b.synced_at)); // the audit chain follows arrival order
throwIfError((await serviceDb.from('scans').insert(scans)).error);

const chain = unwrap(await admin.rpc('verify_audit_chain'));
console.log(`Seeded ${rooms.length} rooms, ${schedules.length} schedules and ${scans.length} scans.`);
console.log(`Missed cleaning: ${MISSED.room} on ${daysBefore(MISSED.daysAgo)}.`);
console.log(`Audit chain: ${chain.valid ? `valid, ${chain.checked} entries` : chain.problem}.`);
console.log(`\nAdmin: ${seed.SEED_ADMIN_EMAIL}\nStaff: ${seed.SEED_STAFF_EMAIL}\nPassword for both: ${seed.SEED_PASSWORD}`);
