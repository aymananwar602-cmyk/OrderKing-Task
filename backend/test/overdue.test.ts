import type { FastifyBaseLogger } from 'fastify';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { notifyOverdue } from '../src/jobs/overdue-notifier.js';
import { serviceDb } from '../src/lib/supabase.js';

const log = { info: vi.fn() } as unknown as FastifyBaseLogger;
const token = `ExponentPushToken[${randomUUID()}]`;
const realFetch = globalThis.fetch;

/** Answers for Expo's push service and lets calls to Supabase through. */
function mockExpo(status: number) {
  const sent: { to: string; title: string }[] = [];
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    if (!String(url).startsWith('https://exp.host')) return realFetch(url, init);
    const messages = JSON.parse(String(init?.body)) as typeof sent;
    if (status === 200) sent.push(...messages);
    return Response.json({ data: messages.map(() => ({ status: 'ok' })) }, { status });
  });
  return sent;
}

beforeAll(async () => {
  const { data } = await serviceDb.auth.admin.createUser({
    email: `push-${randomUUID()}@example.com`, password: 'long-enough-1', email_confirm: true,
  });
  const userId = data.user?.id as string;
  const room = await serviceDb.from('rooms').insert({ name: `Push ${token.slice(18, 26)}`, floor: 9 }).select('id').single();
  // A window that closed just after midnight, on a schedule that started yesterday.
  const schedule = await serviceDb.from('cleaning_schedules').insert({
    room_id: room.data?.id as string, assigned_to: userId, frequency: 'daily',
    window_start: '00:00', window_end: '00:01', active_from: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  });
  expect(schedule.error).toBeNull();
  await serviceDb.from('push_tokens').insert({ token, user_id: userId });
});

afterEach(() => vi.unstubAllGlobals());

const mine = (sent: { to: string }[]) => sent.filter((message) => message.to === token);

it('tries again after the push service was down, then notifies exactly once', async () => {
  mockExpo(503);
  await expect(notifyOverdue(log)).rejects.toThrow('503');

  const sent = mockExpo(200);
  await notifyOverdue(log);
  expect(mine(sent)).toMatchObject([{ title: expect.stringContaining('is overdue') }]);

  await notifyOverdue(log);
  expect(mine(sent)).toHaveLength(1);
});
