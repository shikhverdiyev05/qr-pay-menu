import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDb } from './config/db';
import { env } from './config/env';
import { redis } from './config/redis';
import { logger } from './lib/logger';
import { flushMonitoring, startMonitoring } from './lib/monitoring';
import { startDailyReports } from './modules/finance/daily-report';
import { startReconciliation } from './modules/payments/online';
import { attachRealtime } from './realtime/server';

startMonitoring();
await connectDb();

const server = createServer(createApp());
const io = attachRealtime(server);
server.listen(env.PORT, () => logger.info(`API listening on ${env.PORT}`));
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
const stopReconciliation = startReconciliation();
const stopDailyReports = startDailyReports();

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  stopReconciliation();
  stopDailyReports();
  // Closes the sockets and then the HTTP server.
  void io.close().then(() => {
    void Promise.allSettled([mongoose.disconnect(), redis.quit(), flushMonitoring()]).then(() =>
      process.exit(0),
    );
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
