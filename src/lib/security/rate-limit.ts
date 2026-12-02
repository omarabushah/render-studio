import type { RateLimitScope } from './limits';
import { RATE_LIMITS } from './limits';
import { checkRedisRateLimit, isRedisRateLimitEnabled } from './redis-rate-limit';

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

const PRUNE_THRESHOLD = 10_000;

function pruneExpired(now: number): void {
  if (buckets.size < PRUNE_THRESHOLD) {
    return;
  }
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
  remaining: number;
}

function checkMemoryRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  pruneExpired(now);

  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + config.windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;

  if (bucket.count > config.maxRequests) {
    return {
      allowed: false,
      retryAfterMs: Math.max(0, bucket.resetAt - now),
      remaining: 0,
    };
  }

  return {
    allowed: true,
    retryAfterMs: 0,
    remaining: Math.max(0, config.maxRequests - bucket.count),
  };
}

/**
 * Distributed rate limit when Upstash Redis is configured; otherwise in-process fallback.
 */
export async function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  scope?: RateLimitScope,
): Promise<RateLimitResult> {
  if (scope) {
    const redisResult = await checkRedisRateLimit(key, scope, config);
    if (redisResult) {
      return redisResult;
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
      );
    }
  }

  return checkMemoryRateLimit(key, config);
}

export { isRedisRateLimitEnabled };

/** @internal — test-only reset */
export function resetRateLimitsForTests(): void {
  buckets.clear();
}
