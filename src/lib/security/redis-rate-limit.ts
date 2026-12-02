import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import type { RateLimitConfig, RateLimitResult } from './rate-limit';
import type { RateLimitScope } from './limits';

const limiterCache = new Map<string, Ratelimit>();

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return new Redis({ url, token });
}

function getLimiter(scope: RateLimitScope, config: RateLimitConfig): Ratelimit | null {
  const redis = getRedis();
  if (!redis) {
    return null;
  }

  const cacheKey = `${scope}:${config.windowMs}:${config.maxRequests}`;
  let limiter = limiterCache.get(cacheKey);
  if (!limiter) {
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        config.maxRequests,
        `${Math.max(1, Math.ceil(config.windowMs / 1000))} s`,
      ),
      prefix: `renderx:rl:${scope}`,
      analytics: false,
    });
    limiterCache.set(cacheKey, limiter);
  }
  return limiter;
}

export function isRedisRateLimitEnabled(): boolean {
  return getRedis() !== null;
}

export async function checkRedisRateLimit(
  key: string,
  scope: RateLimitScope,
  config: RateLimitConfig,
): Promise<RateLimitResult | null> {
  const limiter = getLimiter(scope, config);
  if (!limiter) {
    return null;
  }

  const result = await limiter.limit(key);
  const resetMs = result.reset - Date.now();

  return {
    allowed: result.success,
    retryAfterMs: result.success ? 0 : Math.max(0, resetMs),
    remaining: result.remaining,
  };
}
