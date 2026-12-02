import type { BillingAccount, PendingTransaction as DbPending } from '@prisma/client';
import type { PaidTier } from '@/lib/billing/prices';
import type { BillingUserRecord, SubscriptionStatus } from './types';
import type { PendingTransaction, PendingTransactionStatus } from './pending-transactions';
import type { SubscriptionTier } from '@/types';

export function billingRowToRecord(row: BillingAccount): BillingUserRecord {
  return {
    userId: row.userId,
    tier: row.tier as SubscriptionTier,
    subscriptionStatus: row.subscriptionStatus as SubscriptionStatus,
    consumed: row.consumed,
    creditsPoolLimit: row.creditsPoolLimit,
    lastRefillTimestamp: row.lastRefillAt.getTime(),
    currentPeriodEnd: row.currentPeriodEnd?.getTime(),
    autoRenew: row.autoRenew,
    cancelledAt: row.cancelledAt?.getTime() ?? null,
    paymentTransactionId: row.paymentTransactionId,
    paymentConfirmationCode: row.paymentConfirmationCode,
    lastRenewalTransactionId: row.lastRenewalTransactionId,
    tranzilaTerminalId: row.tranzilaTerminalId,
    tranzilaCardToken: row.tranzilaCardToken,
    lastCheckoutSessionId: row.lastCheckoutSessionId,
    updatedAt: row.updatedAt.getTime(),
  };
}

export function recordToBillingUpdate(
  record: BillingUserRecord,
): Omit<BillingAccount, 'id' | 'createdAt'> {
  return {
    userId: record.userId,
    tier: record.tier,
    subscriptionStatus: record.subscriptionStatus,
    consumed: record.consumed,
    creditsPoolLimit: record.creditsPoolLimit,
    lastRefillAt: new Date(record.lastRefillTimestamp),
    currentPeriodEnd: record.currentPeriodEnd
      ? new Date(record.currentPeriodEnd)
      : null,
    autoRenew: record.autoRenew ?? true,
    cancelledAt: record.cancelledAt ? new Date(record.cancelledAt) : null,
    paymentTransactionId: record.paymentTransactionId ?? null,
    paymentConfirmationCode: record.paymentConfirmationCode ?? null,
    lastRenewalTransactionId: record.lastRenewalTransactionId ?? null,
    tranzilaTerminalId: record.tranzilaTerminalId ?? null,
    tranzilaCardToken: record.tranzilaCardToken ?? null,
    lastCheckoutSessionId: record.lastCheckoutSessionId ?? null,
    updatedAt: new Date(record.updatedAt),
  };
}

export function pendingRowToModel(row: DbPending): PendingTransaction {
  return {
    id: row.id,
    userId: row.userId,
    tier: row.tier as PaidTier,
    sum: Number(row.sum),
    thtk: '',
    thtkBindingHash: row.thtkBindingHash,
    status: row.status as PendingTransactionStatus,
    createdAt: row.createdAt.getTime(),
  };
}
