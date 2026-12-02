import { NextResponse } from 'next/server';
import { checkRateLimit } from './rate-limit';
import { RATE_LIMITS, type RateLimitScope } from './limits';
import { getRateLimitKey } from './request-context';

export async function enforceApiRateLimit(
  scope: RateLimitScope,
  userId?: string | null,
): Promise<NextResponse | null> {
  const key = await getRateLimitKey(scope, userId);
  const result = await checkRateLimit(key, RATE_LIMITS[scope], scope);

  if (!result.allowed) {
    const retrySeconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.', code: 'RATE_LIMITED' },
      {
        status: 429,
        headers: { 'Retry-After': String(retrySeconds) },
      },
    );
  }

  return null;
}
