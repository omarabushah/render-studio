import { headers } from 'next/headers';
import type { RateLimitScope } from './limits';

function normalizeIp(raw: string | null): string {
  if (!raw) {
    return 'unknown';
  }
  const first = raw.split(',')[0]?.trim();
  return first && first.length > 0 ? first.slice(0, 64) : 'unknown';
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return normalizeIp(
    h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? h.get('cf-connecting-ip'),
  );
}

export function buildRateLimitKey(
  scope: RateLimitScope,
  ip: string,
  userId?: string | null,
): string {
  if (userId) {
    return `${scope}:uid:${userId}`;
  }
  return `${scope}:ip:${ip}`;
}

export async function getRateLimitKey(
  scope: RateLimitScope,
  userId?: string | null,
): Promise<string> {
  const ip = await getClientIp();
  return buildRateLimitKey(scope, ip, userId);
}
