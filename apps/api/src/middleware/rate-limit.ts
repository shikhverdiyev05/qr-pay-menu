import type { Request, RequestHandler } from 'express';
import { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import { redis } from '../config/redis';
import { AppError } from '../lib/errors';

interface Limit {
  name: string;
  points: number;
  /** Seconds. */
  duration: number;
  /** What shares one counter. The client IP by default. */
  key?: (req: Request) => string;
}

export function rateLimit({ name, points, duration, key }: Limit): RequestHandler {
  const limiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: `rl:${name}`,
    points,
    duration,
  });
  return async (req, res, next) => {
    try {
      await limiter.consume(key?.(req) ?? req.ip ?? 'unknown');
    } catch (err) {
      if (!(err instanceof RateLimiterRes)) throw err;
      res.set('Retry-After', String(Math.ceil(err.msBeforeNext / 1000)));
      throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again later');
    }
    next();
  };
}
