import { randomUUID } from 'node:crypto';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AppError, throwIfError, unwrap } from '../lib/errors.js';
import { qrPayload } from '../lib/qr.js';
import { idParams } from '../lib/schemas.js';
import { serviceDb } from '../lib/supabase.js';
import { authenticate, requireAdmin, userOf } from '../plugins/auth.js';

const roomBody = z.object({
  name: z.string().trim().min(1, 'Enter a room name').max(80),
  floor: z.number().int().min(-5).max(200),
  checklist: z.array(z.string().trim().min(1).max(120)).max(30),
});

const ROOM_WITH_SCHEDULES =
  '*, schedules:cleaning_schedules(id, room_id, assigned_to, frequency, weekday, window_start, window_end, is_active, assignee:profiles(id, name))';

// qr_token is not readable by any signed-in role, so these admin-only routes use the service client.
async function loadRooms(id?: string) {
  let query = serviceDb
    .from('rooms')
    .select(ROOM_WITH_SCHEDULES)
    .order('floor')
    .order('name')
    .order('window_start', { referencedTable: 'cleaning_schedules' });
  if (id) query = query.eq('id', id);
  return unwrap(await query).map((room) => ({ ...room, qr_payload: qrPayload(room) }));
}

async function loadRoom(id: string) {
  const [room] = await loadRooms(id);
  if (!room) throw new AppError(404, 'Room not found');
  return room;
}

const nameTaken = (error: { code: string } | null) => {
  if (error?.code === '23505') throw new AppError(409, 'This floor already has a room with that name');
};

export const roomRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/rooms/my',
    { preHandler: authenticate, schema: { tags: ['Rooms'], summary: "My rooms with today's due status" } },
    async (request) => ({ items: unwrap(await userOf(request).db.rpc('my_rooms_today')) }),
  );

  app.get(
    '/rooms',
    { preHandler: requireAdmin, schema: { tags: ['Rooms'], summary: 'All rooms with QR token and schedules' } },
    async () => ({ items: await loadRooms() }),
  );

  app.post(
    '/rooms',
    {
      preHandler: requireAdmin,
      schema: {
        tags: ['Rooms'],
        summary: 'Create a room with a unique QR token',
        body: roomBody.partial({ checklist: true }),
      },
    },
    async (request, reply) => {
      const result = await serviceDb.from('rooms').insert(request.body).select('id').single();
      nameTaken(result.error);
      return reply.code(201).send(await loadRoom(unwrap(result).id));
    },
  );

  app.patch(
    '/rooms/:id',
    {
      preHandler: requireAdmin,
      schema: {
        tags: ['Rooms'],
        summary: 'Update a room or replace its QR code',
        params: idParams,
        body: roomBody
          .extend({ is_active: z.boolean(), regenerate_qr: z.boolean() })
          .partial()
          .refine((body) => Object.keys(body).length > 0, 'Nothing to update'),
      },
    },
    async (request) => {
      const { regenerate_qr, ...changes } = request.body;
      const update = regenerate_qr ? { ...changes, qr_token: randomUUID() } : changes;
      if (Object.keys(update).length > 0) {
        const { error } = await serviceDb.from('rooms').update(update).eq('id', request.params.id);
        nameTaken(error);
        throwIfError(error);
      }
      return loadRoom(request.params.id);
    },
  );
};
