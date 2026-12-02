import { TIER_CONFIGS, type SubscriptionTier } from '@/types';
import { isPaidTier } from '@/lib/billing/prices';
import { computePeriodEnd } from './period';
import { hasActiveSubscriptionAccess, isSubscriptionRenewable } from './access';
import type { BillingUserRecord } from './types';
import { getBillingUser, upsertBillingUser } from './store';

export interface GrantTierOptions {
  paymentTransactionId?: string | null;
  paymentConfirmationCode?: string | null;
  tranzilaTerminalId?: string | null;
  tranzilaCardToken?: string | null;
  checkoutSessionId?: string | null;
}

/**
 * Upserts billing after first successful subscription payment (myid).
 */
export async function grantTierToUser(
  userId: string,
  tier: SubscriptionTier,
  options: GrantTierOptions = {},
): Promise<{ granted: boolean; record: BillingUserRecord }> {
  if (!isPaidTier(tier)) {
    throw new Error(`Cannot grant non-paid tier: ${tier}`);
  }

  const existing = await getBillingUser(userId);
  const transactionId =
    options.paymentTransactionId ?? options.checkoutSessionId ?? null;

  if (
    transactionId &&
    existing &&
    (existing.paymentTransactionId === transactionId ||
      existing.lastCheckoutSessionId === transactionId) &&
    hasActiveSubscriptionAccess(existing)
  ) {
    return { granted: false, record: existing };
  }

  const now = Date.now();
  const monthlyCredits = TIER_CONFIGS[tier].monthlyCredits;
  const record: BillingUserRecord = {
    userId,
    tier,
    subscriptionStatus: 'active',
    consumed: 0,
    creditsPoolLimit: monthlyCredits,
    lastRefillTimestamp: now,
    currentPeriodEnd: computePeriodEnd(now),
    autoRenew: true,
    cancelledAt: null,
    paymentTransactionId: transactionId ?? existing?.paymentTransactionId ?? null,
    paymentConfirmationCode:
      options.paymentConfirmationCode ?? existing?.paymentConfirmationCode ?? null,
    lastRenewalTransactionId: existing?.lastRenewalTransactionId ?? null,
    tranzilaTerminalId:
      options.tranzilaTerminalId ?? existing?.tranzilaTerminalId ?? null,
    tranzilaCardToken: options.tranzilaCardToken ?? existing?.tranzilaCardToken ?? null,
    lastCheckoutSessionId: transactionId ?? existing?.lastCheckoutSessionId ?? null,
    updatedAt: now,
  };

  await upsertBillingUser(record);
  return { granted: true, record };
}

/**
 * Monthly Tranzila renewal: reset consumed to 0, extend period, keep tier active.
 */
export async function renewSubscriptionCredits(
  userId: string,
  options: {
    paymentTransactionId?: string | null;
    paymentConfirmationCode?: string | null;
    tranzilaTerminalId?: string | null;
    tranzilaCardToken?: string | null;
  } = {},
): Promise<{ renewed: boolean; record: BillingUserRecord }> {
  const existing = await getBillingUser(userId);

  if (!existing || !isSubscriptionRenewable(existing)) {
    throw new Error(`Subscription is not eligible for renewal (user ${userId})`);
  }

  const renewalId = options.paymentTransactionId ?? null;
  if (renewalId && existing.lastRenewalTransactionId === renewalId) {
    return { renewed: false, record: existing };
  }

  const now = Date.now();
  const record: BillingUserRecord = {
    ...existing,
    subscriptionStatus: 'active',
    autoRenew: true,
    consumed: 0,
    lastRefillTimestamp: now,
    currentPeriodEnd: computePeriodEnd(now),
    lastRenewalTransactionId: renewalId ?? existing.lastRenewalTransactionId,
    paymentConfirmationCode:
      options.paymentConfirmationCode ?? existing.paymentConfirmationCode,
    tranzilaTerminalId:
      options.tranzilaTerminalId ?? existing.tranzilaTerminalId,
    tranzilaCardToken: options.tranzilaCardToken ?? existing.tranzilaCardToken,
    updatedAt: now,
  };

  await upsertBillingUser(record);
  return { renewed: true, record };
}

export function billingRecordToStatus(record: BillingUserRecord) {
  const balance = Math.max(0, record.creditsPoolLimit - record.consumed);

  if (record.tier === 'free') {
    return {
      userId: record.userId,
      tier: 'free' as const,
      subscriptionStatus: record.subscriptionStatus,
      consumed: record.consumed,
      monthlyLimit: record.creditsPoolLimit,
      balance,
      lastRefillTimestamp: record.lastRefillTimestamp,
      currentPeriodEnd: null,
      autoRenew: false,
      hasAccess: true,
      tranzilaTerminalId: null,
    };
  }

  const hasAccess = hasActiveSubscriptionAccess(record);

  return {
    userId: record.userId,
    tier: hasAccess ? record.tier : 'free',
    subscriptionStatus: record.subscriptionStatus,
    consumed: record.consumed,
    monthlyLimit: hasAccess ? record.creditsPoolLimit : 0,
    balance: hasAccess ? balance : 0,
    lastRefillTimestamp: record.lastRefillTimestamp,
    currentPeriodEnd: record.currentPeriodEnd ?? null,
    autoRenew: record.autoRenew !== false,
    hasAccess,
    tranzilaTerminalId: record.tranzilaTerminalId ?? null,
  };
}
