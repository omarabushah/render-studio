import { checkRateLimit } from './rate-limit';
import { RATE_LIMITS, type RateLimitScope } from './limits';
import { getRateLimitKey } from './request-context';

export async function enforceActionRateLimit(
  scope: RateLimitScope,
  userId?: string | null,
): Promise<string | null> {
  const key = await getRateLimitKey(scope, userId);
  const result = await checkRateLimit(key, RATE_LIMITS[scope], scope);

  if (!result.allowed) {
    return 'Too many requests. Please wait a few minutes and try again.';
  }

  return null;
}
