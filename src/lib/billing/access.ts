import type { BillingUserRecord, SubscriptionStatus } from './types';
import { computePeriodEnd } from './period';

export function normalizeSubscriptionStatus(
  status: SubscriptionStatus,
): SubscriptionStatus {
  if (status === 'canceled') return 'cancelled';
  return status;
}

/** User retains plan credits until `currentPeriodEnd` after cancelling. */
export function hasActiveSubscriptionAccess(record: BillingUserRecord): boolean {
  const status = normalizeSubscriptionStatus(record.subscriptionStatus);
  if (record.tier === 'free') return false;

  if (status === 'active') {
    return true;
  }

  if (status === 'cancelled') {
    const periodEnd =
      record.currentPeriodEnd ?? computePeriodEnd(record.lastRefillTimestamp);
    return Date.now() < periodEnd;
  }

  return false;
}

export function isSubscriptionRenewable(record: BillingUserRecord): boolean {
  return (
    normalizeSubscriptionStatus(record.subscriptionStatus) === 'active' &&
    record.autoRenew !== false &&
    record.tier !== 'free'
  );
}
