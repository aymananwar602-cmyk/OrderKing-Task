import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { unwrap } from '../lib/errors.js';
import { requireAdmin, userOf } from '../plugins/auth.js';

export const staffRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/staff',
    { preHandler: requireAdmin, schema: { tags: ['Staff'], summary: 'Cleaning staff, for assignment and filters' } },
    async (request) => ({
      items: unwrap(
        await userOf(request).db.from('profiles').select('id, name, email').eq('role', 'staff').order('name'),
      ),
    }),
  );
};
