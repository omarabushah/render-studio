/**
 * One-time migration: .data/billing/*.json → PostgreSQL (Prisma)
 *
 * Prerequisites:
 *   DATABASE_URL in .env.local
 *   npx prisma migrate deploy  (or migrate dev)
 *
 * Usage:
 *   npm run db:migrate-json
 */

import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import { prisma } from '../src/lib/db';
import { createLegacyLinkToken } from '../src/lib/auth/legacy-link-token';
import type { BillingUserRecord } from '../src/lib/billing/types';
import type { PendingTransaction } from '../src/lib/billing/pending-transactions';

const DATA_DIR = path.join(process.cwd(), '.data', 'billing');

function loadJsonFile<T>(filename: string, fallback: T): T {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

async function ensureAuthUser(userId: string, email: string): Promise<void> {
  await prisma.user.upsert({
    where: { id: userId },
    create: {
      id: userId,
      email,
      name: 'Migrated User',
      emailVerified: new Date(),
    },
    update: {},
  });
}

async function migrateBillingUsers(
  users: Record<string, BillingUserRecord>,
): Promise<number> {
  let count = 0;

  for (const [legacyId, record] of Object.entries(users)) {
    const userId = record.userId || legacyId;
    const email = `migrated+${userId}@legacy.renderx.local`;

    await ensureAuthUser(userId, email);

    await prisma.billingAccount.upsert({
      where: { userId },
      create: {
        userId,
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
        paymentTransactionId: record.paymentTransactionId,
        paymentConfirmationCode: record.paymentConfirmationCode,
        lastRenewalTransactionId: record.lastRenewalTransactionId,
        tranzilaTerminalId: record.tranzilaTerminalId,
        tranzilaCardToken: record.tranzilaCardToken,
        lastCheckoutSessionId: record.lastCheckoutSessionId,
      },
      update: {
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
        paymentTransactionId: record.paymentTransactionId,
        paymentConfirmationCode: record.paymentConfirmationCode,
        lastRenewalTransactionId: record.lastRenewalTransactionId,
        tranzilaTerminalId: record.tranzilaTerminalId,
        tranzilaCardToken: record.tranzilaCardToken,
        lastCheckoutSessionId: record.lastCheckoutSessionId,
      },
    });

    count += 1;
    console.log(`  billing user: ${userId} tier=${record.tier}`);
  }

  return count;
}

async function migratePending(
  pending: Record<string, PendingTransaction>,
): Promise<number> {
  let count = 0;

  for (const tx of Object.values(pending)) {
    await ensureAuthUser(
      tx.userId,
      `migrated+${tx.userId}@legacy.renderx.local`,
    );

    await prisma.pendingTransaction.upsert({
      where: { id: tx.id },
      create: {
        id: tx.id,
        userId: tx.userId,
        tier: tx.tier,
        sum: new Prisma.Decimal(tx.sum),
        thtkBindingHash: tx.thtkBindingHash ?? null,
        status: tx.status,
        createdAt: new Date(tx.createdAt),
      },
      update: {
        status: tx.status,
        thtkBindingHash: tx.thtkBindingHash ?? null,
      },
    });

    count += 1;
    console.log(`  pending tx: ${tx.id} status=${tx.status}`);
  }

  return count;
}

async function migrateWebhookEvents(events: string[]): Promise<number> {
  let count = 0;

  for (const id of events) {
    await prisma.processedWebhookEvent.upsert({
      where: { id },
      create: { id },
      update: {},
    });
    count += 1;
  }

  console.log(`  webhook events: ${count}`);
  return count;
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  console.log('Migrating JSON billing data → PostgreSQL\n');

  const users = loadJsonFile<Record<string, BillingUserRecord>>('users.json', {});
  const pending = loadJsonFile<Record<string, PendingTransaction>>(
    'pending-transactions.json',
    {},
  );
  const events = loadJsonFile<string[]>('processed-events.json', []);

  const userCount = await migrateBillingUsers(users);
  const pendingCount = await migratePending(pending);
  const eventCount = await migrateWebhookEvents(events);

  console.log('\n--- Summary ---');
  console.log(`Billing accounts: ${userCount}`);
  console.log(`Pending transactions: ${pendingCount}`);
  console.log(`Processed webhook events: ${eventCount}`);

  console.log('\n--- Legacy link credentials (keep link tokens private) ---');
  for (const [legacyId] of Object.entries(users)) {
    let token: string;
    try {
      token = createLegacyLinkToken(legacyId);
    } catch {
      token = '(set TRANZILA_WEBHOOK_SECRET or LEGACY_LINK_SECRET, then re-run)';
    }
    console.log(`  legacyUserId: ${legacyId}`);
    console.log(`  linkToken:    ${token}`);
    console.log('');
  }

  console.log(
    '\nAfter OAuth sign-in: visit /en/account and submit legacyUserId + linkToken.',
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
