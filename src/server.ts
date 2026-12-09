import { createApp } from './app';
import { env } from './config/env';
import { db } from './config/database';
import { closeErpReader } from './integrations/erp';
const server = createApp().listen(env.PORT, env.HOST, () =>
  console.info(`Hospital API listening on port ${env.PORT}`),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    server.close(() => {
      void Promise.allSettled([db.$disconnect(), closeErpReader()]).finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  });
