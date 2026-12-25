import { createRequire } from 'node:module';
import { apiEnv } from '../settings';

interface Store {
  keys: (pattern: string) => Promise<string[]>;
  del: (keys: string[]) => Promise<number>;
  quit: () => Promise<unknown>;
}
const { Redis } = createRequire(new URL('../../api/package.json', import.meta.url))('ioredis') as {
  Redis: new (url: string) => Store;
};

/**
 * The whole run comes from one address, so without this its sign-ins would add up to the limit
 * that stops password guessing.
 */
export async function clearLimits(): Promise<void> {
  const redis = new Redis(apiEnv.REDIS_URL);
  const counters = await redis.keys('rl:*');
  if (counters.length > 0) await redis.del(counters);
  await redis.quit();
}
