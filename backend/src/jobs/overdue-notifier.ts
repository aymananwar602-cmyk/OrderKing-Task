import type { FastifyBaseLogger } from 'fastify';
import { env } from '../config/env.js';
import { unwrap } from '../lib/errors.js';
import { serviceDb } from '../lib/supabase.js';
import type { OverdueClaim } from '../types/database.js';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100; // Expo's limit per request

interface PushTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
}

/** Notifies the assigned staff once for each cleaning whose window has just closed. */
export async function notifyOverdue(log: FastifyBaseLogger): Promise<number> {
  const overdue = unwrap(await serviceDb.rpc('claim_overdue_notifications'));
  if (overdue.length === 0) return 0;
  try {
    return await send(overdue, log);
  } catch (error) {
    // Give the claims back, so the next check tries again.
    for (const { schedule_id, due_date } of overdue) {
      await serviceDb.from('overdue_notifications').delete().match({ schedule_id, due_date });
    }
    throw error;
  }
}

async function send(overdue: OverdueClaim[], log: FastifyBaseLogger): Promise<number> {
  const tokens = unwrap(
    await serviceDb
      .from('push_tokens')
      .select('token, user_id')
      .in('user_id', [...new Set(overdue.map((item) => item.user_id))]),
  );
  const messages = overdue.flatMap((item) =>
    tokens.filter((token) => token.user_id === item.user_id).map(({ token }) => toMessage(item, token)),
  );

  for (let start = 0; start < messages.length; start += CHUNK) {
    const chunk = messages.slice(start, start + CHUNK);
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(env.EXPO_ACCESS_TOKEN && { authorization: `Bearer ${env.EXPO_ACCESS_TOKEN}` }),
      },
      body: JSON.stringify(chunk),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Expo push service answered ${response.status}`);

    const { data } = (await response.json()) as { data: PushTicket[] };
    const gone = chunk.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered').map((message) => message.to);
    if (gone.length > 0) await serviceDb.from('push_tokens').delete().in('token', gone);
  }
  log.info({ overdue: overdue.length, messages: messages.length }, 'Sent overdue notifications');
  return messages.length;
}

const toMessage = (item: OverdueClaim, to: string) => ({
  to,
  title: `${item.room_name} is overdue`,
  body: `The cleaning window on floor ${item.floor} has closed. Scan the room's QR code when you get there.`,
  sound: 'default',
  channelId: 'overdue',
  data: { url: '/' },
});

export function startOverdueNotifier(log: FastifyBaseLogger): () => void {
  if (env.OVERDUE_CHECK_SECONDS === 0) return () => {};
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    await notifyOverdue(log).catch((error: unknown) => log.error(error, 'Overdue check failed'));
    running = false;
  }, env.OVERDUE_CHECK_SECONDS * 1000);
  return () => clearInterval(timer);
}
