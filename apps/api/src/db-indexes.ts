import mongoose from 'mongoose';
import { connectDb } from './config/db';
import { redis } from './config/redis';
import { logger } from './lib/logger';
import './models';

/**
 * Builds the indexes of every model. Production instances do not build them at start (autoIndex
 * is off), so this runs once per deploy, before the new version takes traffic.
 * It never drops anything: indexes the code no longer declares are only listed.
 */
await connectDb();
try {
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection().catch(() => undefined);
    await model.createIndexes();
    const { toDrop } = await model.diffIndexes();
    if (toDrop.length > 0) {
      logger.warn({ collection: model.collection.name, toDrop }, 'indexes not in the code');
    }
  }
  logger.info(`indexes ready for ${Object.keys(mongoose.models).length} models`);
} finally {
  await mongoose.disconnect();
  await redis.quit();
}
