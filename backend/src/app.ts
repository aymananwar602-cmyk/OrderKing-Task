import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { env } from './config/env.js';
import { authRoutes } from './modules/auth.routes.js';
import { pushRoutes } from './modules/push.routes.js';
import { reportRoutes } from './modules/reports.routes.js';
import { roomRoutes } from './modules/rooms.routes.js';
import { scanRoutes } from './modules/scans.routes.js';
import { scheduleRoutes } from './modules/schedules.routes.js';
import { staffRoutes } from './modules/staff.routes.js';
import { authPlugin } from './plugins/auth.js';
import { errorsPlugin } from './plugins/errors.js';

export async function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(errorsPlugin);
  await app.register(helmet, { crossOriginResourcePolicy: { policy: 'cross-origin' } });
  await app.register(cors, {
    origin: env.CORS_ORIGINS,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    exposedHeaders: ['content-disposition'],
  });
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
    // Behind a proxy every request seems to come from the proxy. Without this, all users share one limit.
    keyGenerator: (request) => {
      const address = env.CLIENT_IP_HEADER && request.headers[env.CLIENT_IP_HEADER];
      return typeof address === 'string' ? address : request.ip;
    },
  });
  await app.register(swagger, {
    openapi: {
      info: { title: 'Cleaning Plan Manager API', version: '1.0.0' },
      components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer' } } },
      security: [{ bearer: [] }],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: '/docs' });
  await app.register(authPlugin);

  app.get('/health', { schema: { hide: true } }, async () => ({ status: 'ok' }));

  await app.register(authRoutes);
  await app.register(roomRoutes);
  await app.register(scheduleRoutes);
  await app.register(scanRoutes);
  await app.register(reportRoutes);
  await app.register(staffRoutes);
  await app.register(pushRoutes);

  return app;
}
