import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';
import { redis } from './config/redis';
import { logger } from './lib/logger';

await connectDb();

const server = createApp().listen(env.PORT, () => logger.info(`API listening on ${env.PORT}`));
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => {
    void Promise.allSettled([mongoose.disconnect(), redis.quit()]).then(() => process.exit(0));
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
