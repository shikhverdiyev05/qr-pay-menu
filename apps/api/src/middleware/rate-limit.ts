import type { RequestHandler } from 'express';
import { RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import { redis } from '../config/redis';
import { AppError } from '../lib/errors';

interface Limit {
  name: string;
  points: number;
  /** Seconds. */
  duration: number;
}

export function rateLimit({ name, points, duration }: Limit): RequestHandler {
  const limiter = new RateLimiterRedis({
    storeClient: redis,
    keyPrefix: `rl:${name}`,
    points,
    duration,
  });
  return async (req, res, next) => {
    try {
      await limiter.consume(req.ip ?? 'unknown');
    } catch (err) {
      if (!(err instanceof RateLimiterRes)) throw err;
      res.set('Retry-After', String(Math.ceil(err.msBeforeNext / 1000)));
      throw new AppError(429, 'RATE_LIMITED', 'Too many requests. Please try again later');
    }
    next();
  };
}
