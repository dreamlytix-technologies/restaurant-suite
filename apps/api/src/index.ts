import { createServer } from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { connectDb, disconnectDb } from './db/connect';
import { closeRealtime, initRealtime } from './realtime/io';
import { logger } from './utils/logger';

async function main() {
  const e = env();
  await connectDb(e.MONGODB_URI);
  const app = createApp();
  const server = createServer(app);
  initRealtime(server, e.CORS_ORIGINS.split(',').map((o) => o.trim()));
  server.listen(e.PORT, () => logger.info(`API listening on http://localhost:${e.PORT}`));

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'shutting down');
    server.close();
    await closeRealtime();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err: err instanceof Error ? err.message : err }, 'failed to start');
  process.exit(1);
});
