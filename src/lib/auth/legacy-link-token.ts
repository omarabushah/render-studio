import { createHmac, timingSafeEqual } from 'crypto';

function getLinkSecret(): string {
  const secret =
    process.env.LEGACY_LINK_SECRET?.trim() ??
    process.env.TRANZILA_WEBHOOK_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      'LEGACY_LINK_SECRET or TRANZILA_WEBHOOK_SECRET (min 16 chars) is required for legacy linking',
    );
  }
  return secret;
}

/** One-time-style token printed during JSON migration (not the raw UUID alone). */
export function createLegacyLinkToken(legacyUserId: string): string {
  return createHmac('sha256', getLinkSecret())
    .update(`legacy-link:${legacyUserId.trim()}`)
    .digest('hex');
}

export function verifyLegacyLinkToken(legacyUserId: string, token: string): boolean {
  const expected = createLegacyLinkToken(legacyUserId);
  const provided = token.trim();
  if (!provided || expected.length !== provided.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}
