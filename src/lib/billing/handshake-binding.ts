import { createHmac, timingSafeEqual } from 'crypto';

function getBindingSecret(): string {
  const secret =
    process.env.TRANZILA_HANDSHAKE_BINDING_SECRET?.trim() ??
    process.env.TRANZILA_WEBHOOK_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      'TRANZILA_HANDSHAKE_BINDING_SECRET or TRANZILA_WEBHOOK_SECRET (min 16 chars) is required',
    );
  }
  return secret;
}

/** HMAC binds a Tranzila thtk to exactly one checkout transaction (myid). */
export function computeHandshakeBinding(transactionId: string, thtk: string): string {
  return createHmac('sha256', getBindingSecret())
    .update(`${transactionId.trim()}\0${thtk.trim()}`)
    .digest('hex');
}

export function verifyHandshakeBinding(
  transactionId: string,
  thtk: string,
  storedHash: string,
): boolean {
  if (!transactionId.trim() || !thtk.trim() || !storedHash.trim()) {
    return false;
  }
  const expected = computeHandshakeBinding(transactionId, thtk);
  if (expected.length !== storedHash.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(storedHash, 'utf8'));
}
