import multipart from '@fastify/multipart';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AppError, unwrap } from '../lib/errors.js';
import { idParams, pagination } from '../lib/schemas.js';
import { authenticate, requireAdmin, userOf } from '../plugins/auth.js';
import { attachPhoto, confirmScan, listScans, syncScans } from './scans.service.js';

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

const scanBody = z.object({
  scan_id: z.uuid().describe('Generated on the phone. Makes retries safe.'),
  qr_token: z.uuid('This is not a room QR code'),
  scanned_at: z.iso.datetime({ offset: true }),
  checklist: z.array(z.object({ label: z.string().min(1).max(120), done: z.boolean() })).max(30).default([]),
});

export const scanRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart, { limits: { files: 1, fields: 0, fileSize: MAX_PHOTO_BYTES } });

  app.post(
    '/scans',
    {
      preHandler: authenticate,
      schema: { tags: ['Scans'], summary: 'Confirm a cleaning. Idempotent on scan_id.', body: scanBody },
    },
    async (request, reply) => {
      const result = await confirmScan(userOf(request).db, request.body);
      return reply.code(result.status === 'created' ? 201 : 200).send(result);
    },
  );

  app.post(
    '/scans/sync',
    {
      preHandler: authenticate,
      schema: {
        tags: ['Scans'],
        summary: 'Sync the offline queue. Duplicates return the existing scan.',
        body: z.object({ scans: z.array(scanBody).min(1).max(50) }),
      },
    },
    async (request) => ({ results: await syncScans(userOf(request).db, request.body.scans) }),
  );

  app.post(
    '/scans/:id/photo',
    {
      preHandler: authenticate,
      schema: {
        tags: ['Scans'],
        summary: 'Attach a proof photo (multipart, one JPEG, PNG or WebP up to 8 MB)',
        params: idParams,
        consumes: ['multipart/form-data'],
      },
    },
    async (request) => {
      const file = request.isMultipart() ? await request.file() : undefined;
      if (!file) throw new AppError(400, 'Attach a photo');
      const { id, db } = userOf(request);
      return attachPhoto(db, id, request.params.id, await file.toBuffer());
    },
  );

  app.get(
    '/scans/my',
    {
      preHandler: authenticate,
      schema: { tags: ['Scans'], summary: 'My scan history', querystring: pagination },
    },
    async (request) => {
      const { id, db } = userOf(request);
      return listScans(db, { user_id: id }, request.query.page, request.query.page_size);
    },
  );

  app.get(
    '/scans',
    {
      preHandler: requireAdmin,
      schema: {
        tags: ['Proof trail'],
        summary: 'All scans with their audit entry, filtered by room, staff and period',
        querystring: pagination.extend({
          room_id: z.uuid().optional(),
          user_id: z.uuid().optional(),
          from: z.iso.date().optional(),
          to: z.iso.date().optional(),
        }),
      },
    },
    async (request) => {
      const { db } = userOf(request);
      const { page, page_size, ...filter } = request.query;
      const result = await listScans(db, filter, page, page_size);

      const entries = unwrap(
        await db
          .from('audit_log')
          .select('id, scan_id, hash')
          .eq('action', 'scan_confirmed')
          .in('scan_id', result.items.map((scan) => scan.id)),
      );
      const audit = new Map(entries.map(({ scan_id, ...entry }) => [scan_id, entry]));
      return { ...result, items: result.items.map((scan) => ({ ...scan, audit: audit.get(scan.id) ?? null })) };
    },
  );
};
