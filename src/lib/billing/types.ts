import type { SubscriptionTier } from '@/types';

export type SubscriptionStatus = 'free' | 'active' | 'cancelled' | 'canceled';

export interface BillingUserRecord {
  userId: string;
  tier: SubscriptionTier;
  subscriptionStatus: SubscriptionStatus;
  consumed: number;
  creditsPoolLimit: number;
  lastRefillTimestamp: number;
  /** End of paid access (ms). After cancel, user keeps credits until this time. */
  currentPeriodEnd?: number;
  /** When false, Tranzila STO is stopped — no further renewals */
  autoRenew?: boolean;
  cancelledAt?: number | null;
  paymentTransactionId?: string | null;
  paymentConfirmationCode?: string | null;
  lastRenewalTransactionId?: string | null;
  tranzilaTerminalId?: string | null;
  tranzilaCardToken?: string | null;
  lastCheckoutSessionId?: string | null;
  updatedAt: number;
}

export interface BillingStatusResponse {
  userId: string | null;
  tier: SubscriptionTier;
  subscriptionStatus: SubscriptionStatus;
  consumed: number;
  monthlyLimit: number;
  balance: number;
  lastRefillTimestamp: number;
  currentPeriodEnd: number | null;
  autoRenew: boolean;
  hasAccess: boolean;
  tranzilaTerminalId: string | null;
}
