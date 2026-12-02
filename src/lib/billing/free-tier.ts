import { REFILL_INTERVAL_MS, ROLLING_REFILL_CREDITS } from '@/lib/subscriptions';
import { prisma } from '@/lib/db';
import { billingRowToRecord, recordToBillingUpdate } from './db-mappers';
import { getBillingUser, upsertBillingUser } from './store';
import type { BillingUserRecord } from './types';

export function applyRollingRefillToRecord(record: BillingUserRecord): BillingUserRecord {
  if (record.tier !== 'free') {
    return record;
  }

  const elapsed = Date.now() - record.lastRefillTimestamp;
  if (elapsed < REFILL_INTERVAL_MS) {
    return record;
  }

  return {
    ...record,
    consumed: 0,
    lastRefillTimestamp: Date.now(),
    updatedAt: Date.now(),
  };
}

export async function getOrCreateBillingRecord(userId: string): Promise<BillingUserRecord> {
  const existing = await getBillingUser(userId);
  if (existing) {
    return existing;
  }

  const userExists = await prisma.user.findUnique({ where: { id: userId } });
  if (!userExists) {
    throw new Error(`Cannot create billing account: user ${userId} does not exist`);
  }

  const now = Date.now();
  const record: BillingUserRecord = {
    userId,
    tier: 'free',
    subscriptionStatus: 'free',
    consumed: 0,
    creditsPoolLimit: ROLLING_REFILL_CREDITS,
    lastRefillTimestamp: now,
    updatedAt: now,
  };

  await upsertBillingUser(record);
  return record;
}

export async function applyRollingRefillPersisted(
  userId: string,
): Promise<BillingUserRecord> {
  let record = await getOrCreateBillingRecord(userId);
  const afterRefill = applyRollingRefillToRecord(record);
  if (afterRefill !== record) {
    await upsertBillingUser(afterRefill);
    record = afterRefill;
  }
  return record;
}
