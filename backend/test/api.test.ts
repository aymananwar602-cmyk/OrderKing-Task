/**
 * End-to-end API tests against a running local Supabase (see .env). They create their own
 * users and rooms, so they can run on a seeded database.
 */
import { createClient } from '@supabase/supabase-js';
import type { FastifyInstance, InjectOptions } from 'fastify';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { serviceDb } from '../src/lib/supabase.js';

let app: FastifyInstance;
const run = randomUUID().slice(0, 8);
const password = 'correct-horse-battery';
const tokens = { admin: '', mona: '', omar: '' };
const userIds = { admin: '', mona: '', omar: '' };
let room: { id: string; qr_token: string; qr_payload: string };

type Who = keyof typeof tokens;

async function call(who: Who | null, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) {
  const options: InjectOptions = { method, url };
  if (who) options.headers = { authorization: `Bearer ${tokens[who]}` };
  if (payload) options.payload = payload;
  const response = await app.inject(options);
  return { status: response.statusCode, body: response.json(), response };
}

const scan = (overrides: object = {}) => ({
  scan_id: randomUUID(),
  qr_token: room.qr_token,
  scanned_at: new Date().toISOString(),
  checklist: [{ label: 'Floor cleaned', done: true }],
  ...overrides,
});

beforeAll(async () => {
  app = await buildApp();
  for (const who of ['admin', 'mona', 'omar'] as const) {
    const email = `${who}-${run}@example.com`;
    const registered = await call(null, 'POST', '/auth/register', { name: who, email, password });
    expect(registered.status).toBe(201);
    tokens[who] = registered.body.session.access_token;
    userIds[who] = (await call(who, 'GET', '/auth/me')).body.id;
  }
  await serviceDb.from('profiles').update({ role: 'admin' }).eq('id', userIds.admin);
  const login = await call(null, 'POST', '/auth/login', { email: `admin-${run}@example.com`, password });
  tokens.admin = login.body.session.access_token;

  const created = await call('admin', 'POST', '/rooms', { name: `Lab ${run}`, floor: 3 });
  expect(created.status).toBe(201);
  room = created.body;
  const schedule = await call('admin', 'POST', `/rooms/${room.id}/schedules`, {
    assigned_to: userIds.mona,
    frequency: 'daily',
    window_start: '00:00',
    window_end: '23:59',
  });
  expect(schedule.status).toBe(201);
});

afterAll(async () => {
  await serviceDb.from('rooms').update({ is_active: false }).eq('id', room.id);
  await app.close();
});

describe('auth', () => {
  it('starts every sign-up as staff, whatever the client asks for', async () => {
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
    const { data } = await supabase.auth.signUp({
      email: `mallory-${run}@example.com`,
      password,
      options: { data: { name: 'Mallory', role: 'admin' } },
    });
    const response = await app.inject({
      url: '/auth/me',
      headers: { authorization: `Bearer ${data.session?.access_token}` },
    });
    expect(response.json().role).toBe('staff');
  });

  it('answers with one error format', async () => {
    const invalid = await call(null, 'POST', '/auth/register', { name: '', email: 'nope', password: 'short' });
    expect(invalid.body).toEqual({ statusCode: 400, error: 'Bad Request', message: expect.stringContaining('email') });
    const wrong = await call(null, 'POST', '/auth/login', { email: `mona-${run}@example.com`, password: 'wrong' });
    expect(wrong.body).toEqual({ statusCode: 401, error: 'Unauthorized', message: 'Email or password is incorrect' });
    expect((await call(null, 'GET', '/nowhere')).body.statusCode).toBe(404);
  });

  it('does not reveal whether an email has an account', async () => {
    const known = await call(null, 'POST', '/auth/forgot-password', { email: `mona-${run}@example.com` });
    const unknown = await call(null, 'POST', '/auth/forgot-password', { email: 'ghost@example.com' });
    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
  });

  it('keeps staff out of admin routes and strangers out of everything', async () => {
    const period = 'from=2026-01-01&to=2026-01-07';
    for (const url of ['/rooms', '/scans', '/staff', '/audit/verify', '/reports/summary', `/reports/overdue?${period}`, `/reports/proof?${period}&format=csv`]) {
      expect((await call('mona', 'GET', url)).status, url).toBe(403);
      expect((await call(null, 'GET', url)).status, url).toBe(401);
    }
  });
});

describe('rooms and schedules', () => {
  it('replaces the QR token on request and refuses the old one', async () => {
    const { body } = await call('admin', 'POST', '/rooms', { name: `Attic ${run}`, floor: 3 });
    const updated = await call('admin', 'PATCH', `/rooms/${body.id}`, { regenerate_qr: true });
    expect(updated.body.qr_token).not.toBe(body.qr_token);
    const old = await call('mona', 'POST', '/scans', scan({ qr_token: body.qr_token }));
    expect(old.status).toBe(404);
    await call('admin', 'PATCH', `/rooms/${body.id}`, { is_active: false });
    const closed = await call('mona', 'POST', '/scans', scan({ qr_token: updated.body.qr_token }));
    expect(closed.status).toBe(409);
  });

  it('refuses duplicate names and impossible windows', async () => {
    expect((await call('admin', 'POST', '/rooms', { name: `Lab ${run}`, floor: 3 })).status).toBe(409);
    const base = { assigned_to: userIds.omar, window_start: '10:00', window_end: '09:00' };
    expect((await call('admin', 'POST', `/rooms/${room.id}/schedules`, { ...base, frequency: 'daily' })).status).toBe(400);
    const weekly = { ...base, frequency: 'weekly', window_end: '12:00' };
    expect((await call('admin', 'POST', `/rooms/${room.id}/schedules`, weekly)).status).toBe(400);
  });

  it('checks a schedule change against the fields that stay the same', async () => {
    const { body } = await call('admin', 'POST', `/rooms/${room.id}/schedules`, {
      assigned_to: userIds.omar, frequency: 'weekly', weekday: 2, window_start: '10:00', window_end: '12:00',
    });
    expect((await call('admin', 'PATCH', `/schedules/${body.id}`, { window_start: '13:00' })).status).toBe(400);
    const daily = await call('admin', 'PATCH', `/schedules/${body.id}`, { frequency: 'daily', is_active: false });
    expect(daily.body).toMatchObject({ frequency: 'daily', weekday: null, is_active: false });
  });
});

describe('scans', () => {
  it('turns a due room into a done one, once, however often the phone retries', async () => {
    const mine = async () =>
      (await call('mona', 'GET', '/rooms/my')).body.items.find((item: { room_id: string }) => item.room_id === room.id);
    expect((await mine()).status).toBe('due');

    const input = scan();
    const attempts = await Promise.all(Array.from({ length: 5 }, () => call('mona', 'POST', '/scans', input)));
    expect(attempts.filter(({ status }) => status === 201)).toHaveLength(1);
    expect(attempts.filter(({ status }) => status === 200)).toHaveLength(4);
    expect(attempts[0]?.body.scan).toMatchObject({ id: input.scan_id, timing: 'on_time' });
    expect((await mine()).status).toBe('done');
  });

  it('counts two different scans of one planned cleaning as one cleaning and one extra', async () => {
    const second = await call('mona', 'POST', '/scans', scan());
    expect(second.body.scan.timing).toBe('extra');
  });

  it('syncs a queue item by item and reports duplicates', async () => {
    const good = scan();
    const bad = scan({ qr_token: randomUUID() });
    const future = scan({ scanned_at: new Date(Date.now() + 3_600_000).toISOString() });
    const first = await call('mona', 'POST', '/scans/sync', { scans: [good, bad, future] });
    expect(first.body.results.map((result: { status: string }) => result.status)).toEqual(['created', 'rejected', 'rejected']);
    const again = await call('mona', 'POST', '/scans/sync', { scans: [good] });
    expect(again.body.results[0]).toMatchObject({ status: 'duplicate', scan: { id: good.scan_id } });
  });

  it('does not let one person reuse or see the scans of another', async () => {
    const input = scan();
    await call('mona', 'POST', '/scans', input);
    expect((await call('omar', 'POST', '/scans', input)).status).toBe(409);
    expect((await call('omar', 'GET', '/scans/my')).body.total).toBe(0);
  });

  it('accepts a real photo once and rejects anything else', async () => {
    const input = scan();
    await call('mona', 'POST', '/scans', input);
    const upload = (who: Who, bytes: Buffer) => {
      const boundary = 'test-boundary';
      const head = `--${boundary}\r\ncontent-disposition: form-data; name="photo"; filename="p.jpg"\r\ncontent-type: image/jpeg\r\n\r\n`;
      return app.inject({
        method: 'POST',
        url: `/scans/${input.scan_id}/photo`,
        headers: { authorization: `Bearer ${tokens[who]}`, 'content-type': `multipart/form-data; boundary=${boundary}` },
        payload: Buffer.concat([Buffer.from(head), bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]),
      });
    };
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
    expect((await upload('mona', Buffer.from('<script>'))).statusCode).toBe(415);
    expect((await upload('omar', jpeg)).statusCode).toBe(404);
    const first = await upload('mona', jpeg);
    expect(first.statusCode).toBe(200);
    expect(first.json().photo_url).toContain('token=');
    expect((await upload('mona', jpeg)).statusCode).toBe(200);
  });
});

describe('proof trail', () => {
  const today = () => new Date().toISOString().slice(0, 10);
  const weekAgo = () => new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);
  const tomorrow = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  it('lists scans with their audit entry and filters them', async () => {
    const all = await call('admin', 'GET', `/scans?room_id=${room.id}&page_size=2`);
    expect(all.body.items).toHaveLength(2);
    expect(all.body.items[0].audit.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await call('admin', 'GET', `/scans?room_id=${room.id}&user_id=${userIds.omar}`)).body.total).toBe(0);
    expect((await call('admin', 'GET', '/scans?page=9999')).body.items).toEqual([]);
  });

  it('exports CSV and PDF for a room and checks the period', async () => {
    const query = `from=${weekAgo()}&to=${tomorrow()}&room_id=${room.id}`;
    const csv = await app.inject({ url: `/reports/proof?${query}&format=csv`, headers: { authorization: `Bearer ${tokens.admin}` } });
    expect(csv.body).toContain(`Lab ${run}`);
    const pdf = await app.inject({ url: `/reports/proof?${query}&format=pdf`, headers: { authorization: `Bearer ${tokens.admin}` } });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await call('admin', 'GET', `/reports/overdue?from=${today()}&to=${weekAgo()}`)).status).toBe(400);
  });

  it('has an intact audit chain that cannot be edited', async () => {
    expect((await call('admin', 'GET', '/audit/verify')).body.valid).toBe(true);
    const { error } = await serviceDb.from('audit_log').update({ action: 'photo_attached' }).gt('id', 0);
    expect(error?.code).toBe('42501');
  });

  it('notices a scan that was changed behind the API', async () => {
    const { data } = await serviceDb.from('scans').select('id, scanned_at').eq('room_id', room.id).limit(1).single();
    if (!data) throw new Error('no scan');
    await serviceDb.from('scans').update({ scanned_at: '2020-01-01T00:00:00Z' }).eq('id', data.id);
    expect((await call('admin', 'GET', '/audit/verify')).body).toMatchObject({
      valid: false, problem: 'The scan was changed after it was confirmed',
    });
    await serviceDb.from('scans').update({ scanned_at: data.scanned_at }).eq('id', data.id);
    expect((await call('admin', 'GET', '/audit/verify')).body.valid).toBe(true);
  });
});

describe('row level security, going around the API', () => {
  const direct = (who: Who) =>
    createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { accessToken: async () => tokens[who] });

  it('never shows a QR token to staff', async () => {
    expect((await direct('mona').from('rooms').select('qr_token')).error?.code).toBe('42501');
    expect((await direct('mona').from('rooms').select('id, name')).data).toContainEqual({ id: room.id, name: `Lab ${run}` });
  });

  it('refuses direct writes and privilege escalation', async () => {
    const db = direct('mona');
    const row = { id: randomUUID(), room_id: room.id, user_id: userIds.mona, scanned_at: new Date().toISOString() };
    expect((await db.from('scans').insert(row)).error?.code).toBe('42501');
    expect((await db.from('profiles').update({ role: 'admin' }).eq('id', userIds.mona)).error?.code).toBe('42501');
    expect((await db.from('cleaning_schedules').insert({ room_id: room.id, assigned_to: userIds.mona, frequency: 'daily', window_start: '08:00', window_end: '09:00' })).error?.code).toBe('42501');
    expect((await db.rpc('dashboard_summary')).error?.code).toBe('42501');
    expect((await db.rpc('attach_scan_photo', { p_scan_id: row.id, p_path: 'x' })).error?.code).toBe('42501');
    expect((await db.from('audit_log').select('id')).data).toEqual([]);
  });

  it('shows nothing to anonymous callers', async () => {
    const anonymous = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);
    for (const table of ['profiles', 'rooms', 'scans', 'audit_log', 'cleaning_schedules', 'push_tokens']) {
      expect((await anonymous.from(table).select('*')).error, table).not.toBeNull();
    }
  });
});
