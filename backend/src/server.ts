import { buildApp } from './app.js';
import { env } from './config/env.js';
import { startOverdueNotifier } from './jobs/overdue-notifier.js';

const app = await buildApp({ logger: true });
const stopNotifier = startOverdueNotifier(app.log);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    stopNotifier();
    void app.close().then(() => process.exit(0));
  });
}

await app.listen({ host: env.HOST, port: env.PORT });
