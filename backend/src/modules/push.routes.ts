import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { throwIfError } from '../lib/errors.js';
import { serviceDb } from '../lib/supabase.js';
import { authenticate, userOf } from '../plugins/auth.js';

const body = z.object({ token: z.string().regex(/^Expo(nent)?PushToken\[.+\]$/, 'Not an Expo push token').max(200) });

export const pushRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/push-tokens',
    { preHandler: authenticate, schema: { tags: ['Push'], summary: 'Register this phone for overdue alerts', body } },
    async (request, reply) => {
      // A shared phone belongs to whoever signed in last.
      const { error } = await serviceDb.from('push_tokens').upsert({
        token: request.body.token,
        user_id: userOf(request).id,
        updated_at: new Date().toISOString(),
      });
      throwIfError(error);
      return reply.code(204).send();
    },
  );

  app.delete(
    '/push-tokens',
    { preHandler: authenticate, schema: { tags: ['Push'], summary: 'Stop alerts on this phone', body } },
    async (request, reply) => {
      const { error } = await serviceDb
        .from('push_tokens')
        .delete()
        .eq('token', request.body.token)
        .eq('user_id', userOf(request).id);
      throwIfError(error);
      return reply.code(204).send();
    },
  );
};
