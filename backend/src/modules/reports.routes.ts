import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { unwrap } from '../lib/errors.js';
import { limitPeriod, period } from '../lib/schemas.js';
import { requireAdmin, userOf } from '../plugins/auth.js';
import { proofToCsv } from './proof/proof.csv.js';
import { proofToPdf } from './proof/proof.pdf.js';
import { loadProof } from './proof/proof.service.js';

export const reportRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', async (request, reply) => {
    for (const check of requireAdmin) await check.call(app, request, reply);
  });

  app.get(
    '/reports/summary',
    { schema: { tags: ['Reports'], summary: 'Dashboard figures for today and the last 7 days' } },
    async (request) => unwrap(await userOf(request).db.rpc('dashboard_summary')),
  );

  app.get(
    '/reports/overdue',
    {
      schema: {
        tags: ['Reports'],
        summary: 'Overdue and missed cleanings per schedule',
        querystring: limitPeriod(
          period.extend({ room_id: z.uuid().optional(), user_id: z.uuid().optional() }),
        ),
      },
    },
    async (request) => {
      const { from, to, room_id, user_id } = request.query;
      let query = userOf(request)
        .db.rpc('cleaning_report', { p_from: from, p_to: to })
        .in('status', ['overdue', 'missed']);
      if (room_id) query = query.eq('room_id', room_id);
      if (user_id) query = query.eq('assigned_to', user_id);
      return { items: unwrap(await query) };
    },
  );

  app.get(
    '/reports/proof',
    {
      schema: {
        tags: ['Reports'],
        summary: 'Proof of cleaning for a room and period, as PDF or CSV',
        querystring: limitPeriod(
          period.extend({
            room_id: z.uuid().optional().describe('Leave out for all rooms'),
            user_id: z.uuid().optional(),
            format: z.enum(['pdf', 'csv']),
          }),
        ),
      },
    },
    async (request, reply) => {
      const { format, ...filter } = request.query;
      const proof = await loadProof(userOf(request).db, filter);
      const file = `cleaning-proof_${filter.from}_${filter.to}.${format}`;
      return reply
        .header('content-disposition', `attachment; filename="${file}"`)
        .type(format === 'pdf' ? 'application/pdf' : 'text/csv; charset=utf-8')
        .send(format === 'pdf' ? await proofToPdf(proof) : proofToCsv(proof));
    },
  );

  app.get(
    '/audit/verify',
    { schema: { tags: ['Proof trail'], summary: 'Recompute the audit log hash chain' } },
    async (request) => unwrap(await userOf(request).db.rpc('verify_audit_chain')),
  );
};
