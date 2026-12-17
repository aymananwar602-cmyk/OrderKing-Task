import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AppError, unwrap } from '../lib/errors.js';
import { idParams } from '../lib/schemas.js';
import { requireAdmin, userOf } from '../plugins/auth.js';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Use HH:MM');

const scheduleFields = z.object({
  assigned_to: z.uuid(),
  frequency: z.enum(['daily', 'weekdays', 'weekly']),
  weekday: z.number().int().min(0).max(6).nullable().describe('0 = Sunday. Weekly schedules only.'),
  window_start: time,
  window_end: time,
});

type Rules = Pick<z.infer<typeof scheduleFields>, 'frequency' | 'window_start' | 'window_end'> & {
  weekday?: number | null;
};

function findProblem(schedule: Rules): { path: string[]; message: string } | null {
  if (schedule.window_end.slice(0, 5) <= schedule.window_start.slice(0, 5)) {
    return { path: ['window_end'], message: 'The window must end after it starts' };
  }
  if (schedule.frequency === 'weekly' && schedule.weekday == null) {
    return { path: ['weekday'], message: 'Choose a day for a weekly schedule' };
  }
  return null;
}

const COLUMNS = 'id, room_id, assigned_to, frequency, weekday, window_start, window_end, is_active';

export const scheduleRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/rooms/:id/schedules',
    {
      preHandler: requireAdmin,
      schema: {
        tags: ['Schedules'],
        summary: 'Add a schedule to a room',
        params: idParams,
        body: scheduleFields.partial({ weekday: true }).superRefine((body, context) => {
          const problem = findProblem(body);
          if (problem) context.addIssue({ code: 'custom', ...problem });
        }),
      },
    },
    async (request, reply) => {
      const { body, params } = request;
      const { db } = userOf(request);
      const schedule = unwrap(
        await db
          .from('cleaning_schedules')
          .insert({ ...body, weekday: body.frequency === 'weekly' ? body.weekday : null, room_id: params.id })
          .select(COLUMNS)
          .single(),
      );
      return reply.code(201).send(schedule);
    },
  );

  app.patch(
    '/schedules/:id',
    {
      preHandler: requireAdmin,
      schema: {
        tags: ['Schedules'],
        summary: 'Update or deactivate a schedule',
        params: idParams,
        body: scheduleFields
          .extend({ is_active: z.boolean() })
          .partial()
          .refine((body) => Object.keys(body).length > 0, 'Nothing to update'),
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const current = unwrap(
        await db.from('cleaning_schedules').select(COLUMNS).eq('id', request.params.id).maybeSingle(),
      );
      if (!current) throw new AppError(404, 'Schedule not found');

      // Rules span several fields, so check the schedule as it will be, not just the changed part.
      const { body } = request;
      const next = {
        frequency: body.frequency ?? current.frequency,
        weekday: body.weekday === undefined ? current.weekday : body.weekday,
        window_start: body.window_start ?? current.window_start,
        window_end: body.window_end ?? current.window_end,
      };
      const problem = findProblem(next);
      if (problem) throw new AppError(400, problem.message);

      return unwrap(
        await db
          .from('cleaning_schedules')
          .update({ ...body, weekday: next.frequency === 'weekly' ? next.weekday : null })
          .eq('id', request.params.id)
          .select(COLUMNS)
          .single(),
      );
    },
  );
};
