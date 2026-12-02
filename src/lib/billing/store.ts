import { prisma } from '@/lib/db';
import { computePeriodEnd } from './period';
import { hasActiveSubscriptionAccess, normalizeSubscriptionStatus } from './access';
import { billingRowToRecord, recordToBillingUpdate } from './db-mappers';
import type { BillingUserRecord } from './types';

function migrateRecord(record: BillingUserRecord): BillingUserRecord {
  const status = normalizeSubscriptionStatus(record.subscriptionStatus);
  return {
    ...record,
    subscriptionStatus: status,
    autoRenew: record.autoRenew ?? status === 'active',
    currentPeriodEnd:
      record.currentPeriodEnd ?? computePeriodEnd(record.lastRefillTimestamp),
  };
}

/** Expire cancelled subscriptions whose paid period has ended. */
export async function resolveBillingUser(
  userId: string,
): Promise<BillingUserRecord | null> {
  const row = await prisma.billingAccount.findUnique({ where: { userId } });
  if (!row) {
    return null;
  }

  let record = migrateRecord(billingRowToRecord(row));
  const status = normalizeSubscriptionStatus(record.subscriptionStatus);

  if (
    status === 'cancelled' &&
    record.currentPeriodEnd &&
    Date.now() >= record.currentPeriodEnd
  ) {
    record = {
      ...record,
      tier: 'free',
      subscriptionStatus: 'free',
      autoRenew: false,
      creditsPoolLimit: 0,
      updatedAt: Date.now(),
    };
    const data = recordToBillingUpdate(record);
    await prisma.billingAccount.update({
      where: { userId },
      data,
    });
  }

  return record;
}

export async function getBillingUser(userId: string): Promise<BillingUserRecord | null> {
  return resolveBillingUser(userId);
}

export async function upsertBillingUser(record: BillingUserRecord): Promise<void> {
  const data = recordToBillingUpdate(migrateRecord(record));
  await prisma.billingAccount.upsert({
    where: { userId: record.userId },
    create: data,
    update: data,
  });
}

/**
 * Graceful cancel: stops auto-renewal only. User keeps tier + remaining credits until
 * `currentPeriodEnd`.
 */
export async function setSubscriptionCancelled(
  userId: string,
): Promise<BillingUserRecord | null> {
  const existing = await getBillingUser(userId);
  if (!existing) {
    return null;
  }

  const status = normalizeSubscriptionStatus(existing.subscriptionStatus);
  if (status !== 'active') {
    return existing;
  }

  const periodEnd =
    existing.currentPeriodEnd ?? computePeriodEnd(existing.lastRefillTimestamp);

  const record: BillingUserRecord = {
    ...existing,
    subscriptionStatus: 'cancelled',
    autoRenew: false,
    cancelledAt: Date.now(),
    currentPeriodEnd: periodEnd,
    updatedAt: Date.now(),
  };

  await upsertBillingUser(record);
  return record;
}

export async function isWebhookEventProcessed(eventId: string): Promise<boolean> {
  const row = await prisma.processedWebhookEvent.findUnique({
    where: { id: eventId.trim() },
  });
  return Boolean(row);
}

export async function markWebhookEventProcessed(eventId: string): Promise<void> {
  const id = eventId.trim();
  if (!id) {
    return;
  }
  await prisma.processedWebhookEvent.upsert({
    where: { id },
    create: { id },
    update: {},
  });
}

export function myidEventKey(myid: string): string {
  return `myid:${myid.trim()}`;
}

export function renewalEventKey(index: string): string {
  return `renewal:${index.trim()}`;
}

export async function isMyidAlreadyProcessed(myid: string): Promise<boolean> {
  const key = myid.trim();
  if (!key) {
    return false;
  }

  if (await isWebhookEventProcessed(myidEventKey(key))) {
    return true;
  }

  const paid = await prisma.billingAccount.findFirst({
    where: {
      OR: [{ paymentTransactionId: key }, { lastCheckoutSessionId: key }],
      subscriptionStatus: { in: ['active', 'cancelled'] },
      tier: { not: 'free' },
    },
  });

  if (!paid) {
    return false;
  }

  return hasActiveSubscriptionAccess(migrateRecord(billingRowToRecord(paid)));
}

export async function isRenewalAlreadyProcessed(index: string): Promise<boolean> {
  const key = index.trim();
  if (!key) {
    return false;
  }
  return isWebhookEventProcessed(renewalEventKey(key));
}

export async function findBillingUserByPaymentTransactionId(
  myid: string,
): Promise<BillingUserRecord | null> {
  const row = await prisma.billingAccount.findFirst({
    where: {
      OR: [{ paymentTransactionId: myid }, { lastCheckoutSessionId: myid }],
    },
  });
  return row ? migrateRecord(billingRowToRecord(row)) : null;
}
