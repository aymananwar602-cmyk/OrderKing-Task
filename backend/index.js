// Entry point on Vercel. Vercel runs the exported (req, res) handler; it never calls listen().
import 'fastify';
import { buildApp } from './dist/app.js';
import { startOverdueNotifier } from './dist/jobs/overdue-notifier.js';

const app = await buildApp({ logger: true });
await app.ready();
startOverdueNotifier(app.log);

export default (req, res) => app.server.emit('request', req, res);
