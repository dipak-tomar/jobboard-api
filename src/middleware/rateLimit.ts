import { NextFunction, Request, Response } from 'express';
import { config } from '../config';
import { redis } from '../lib/redis';

/**
 * Fixed-window rate limiter backed by Redis.
 * INCR + EXPIRE on a per-client key, so the limit is shared across app instances.
 */
export async function rateLimit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = req.ip ?? 'unknown';
    const window = Math.floor(Date.now() / 1000 / config.rateLimitWindowSeconds);
    const key = `rl:${id}:${window}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, config.rateLimitWindowSeconds);
    res.setHeader('X-RateLimit-Limit', String(config.rateLimitMax));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, config.rateLimitMax - count)));
    if (count > config.rateLimitMax) {
      res.setHeader('Retry-After', String(config.rateLimitWindowSeconds));
      return res.status(429).json({ error: 'rate_limited' });
    }
    next();
  } catch (err) {
    next(err);
  }
}
