import type { RateLimitConfig } from './rate-limit';

export const RATE_LIMITS = {
  /** Checkout session creation */
  checkoutBegin: { windowMs: 15 * 60_000, maxRequests: 8 },
  /** Tranzila handshake token */
  handshake: { windowMs: 15 * 60_000, maxRequests: 15 },
  /** AI render (Replicate cost) */
  render: { windowMs: 60 * 60_000, maxRequests: 30 },
  /** Credit debit API */
  creditsConsume: { windowMs: 60 * 60_000, maxRequests: 120 },
  /** Post-checkout billing poll */
  billingSync: { windowMs: 10 * 60_000, maxRequests: 40 },
  /** Subscription cancel */
  cancelSubscription: { windowMs: 60 * 60_000, maxRequests: 5 },
  /** PayPal order create */
  paypalCreate: { windowMs: 15 * 60_000, maxRequests: 10 },
  /** PayPal capture after approval */
  paypalCapture: { windowMs: 15 * 60_000, maxRequests: 15 },
  /** Authenticated webhook flood guard (per IP) */
  webhook: { windowMs: 60_000, maxRequests: 120 },
  /** Presentation board export (remote fetch + sharp compositing) */
  exportBoard: { windowMs: 60 * 60_000, maxRequests: 30 },
  /** Vision analysis of uploaded structural guide */
  analyze: { windowMs: 60 * 60_000, maxRequests: 20 },
} as const satisfies Record<string, RateLimitConfig>;

export type RateLimitScope = keyof typeof RATE_LIMITS;
