import { isRedisRateLimitEnabled } from './redis-rate-limit';

export function assertProductionSecurityConfig(): void {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }

  if (process.env.DEV_AUTH_EMAIL?.trim() || process.env.DEV_AUTH_PASSWORD?.trim()) {
    throw new Error(
      'DEV_AUTH_EMAIL / DEV_AUTH_PASSWORD must not be set in production',
    );
  }

  if (!isRedisRateLimitEnabled()) {
    throw new Error(
      'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
    );
  }

  if (!process.env.AUTH_SECRET?.trim() && !process.env.NEXTAUTH_SECRET?.trim()) {
    throw new Error('AUTH_SECRET is required in production');
  }

  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is required in production');
  }
}
