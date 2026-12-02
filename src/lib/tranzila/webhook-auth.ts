import { createHmac, timingSafeEqual } from 'crypto';

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function getWebhookSecret(): string | null {
  const secret = process.env.TRANZILA_WEBHOOK_SECRET?.trim();
  if (!secret || secret.length < 16) {
    return null;
  }
  return secret;
}

export function isWebhookAuthConfigured(): boolean {
  return getWebhookSecret() !== null;
}

/**
 * Verifies shared-secret on Tranzila notify callbacks.
 * Configure the same value in your reverse proxy or Tranzila notify URL if supported.
 */
export function verifyTranzilaPayloadSignature(
  rawBody: string,
  request: Request,
): boolean {
  const signingKey = process.env.TRANZILA_WEBHOOK_SIGNING_KEY?.trim();
  const signature =
    request.headers.get('x-tranzila-signature') ??
    request.headers.get('x-webhook-signature') ??
    '';

  if (!signingKey || !signature) {
    return false;
  }

  const expected = createHmac('sha256', signingKey).update(rawBody).digest('hex');
  if (expected.length !== signature.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export function isTranzilaPayloadSignatureConfigured(): boolean {
  return Boolean(process.env.TRANZILA_WEBHOOK_SIGNING_KEY?.trim());
}

export function verifyWebhookAuth(request: Request): boolean {
  const expected = getWebhookSecret();
  if (!expected) {
    return false;
  }

  const headerSecret =
    request.headers.get('x-tranzila-webhook-secret') ??
    request.headers.get('x-webhook-secret');

  if (headerSecret && safeEqual(headerSecret, expected)) {
    return true;
  }

  const auth = request.headers.get('authorization') ?? '';
  const bearer = auth.replace(/^Bearer\s+/i, '').trim();
  if (bearer && safeEqual(bearer, expected)) {
    return true;
  }

  return false;
}
