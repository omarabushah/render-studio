export type PayPalMode = 'sandbox' | 'live';

export function getPayPalMode(): PayPalMode {
  const mode = process.env.PAYPAL_MODE?.trim().toLowerCase();
  return mode === 'live' ? 'live' : 'sandbox';
}

export function getPayPalApiBase(): string {
  return getPayPalMode() === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

/** Public — safe for client bundle via NEXT_PUBLIC_ prefix. */
export function getPayPalClientId(): string | null {
  const id = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim();
  return id && id.length > 0 ? id : null;
}

/** Server-only — never import from client components. */
export function getPayPalClientSecret(): string {
  const secret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!secret) {
    throw new Error('PAYPAL_CLIENT_SECRET is not configured');
  }
  return secret;
}

export function isPayPalConfigured(): boolean {
  return Boolean(getPayPalClientId() && process.env.PAYPAL_CLIENT_SECRET?.trim());
}
