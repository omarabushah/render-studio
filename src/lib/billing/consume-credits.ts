import { randomUUID } from 'crypto';
import { CREDIT_COSTS, type CreditAction } from '@/types';
import { prisma } from '@/lib/db';
import { hasActiveSubscriptionAccess } from './access';
import { billingRowToRecord } from './db-mappers';
import { applyRollingRefillPersisted } from './free-tier';
import type { BillingUserRecord } from './types';

export type ServerConsumeError = 'insufficient_credits' | 'unauthorized';

export interface ServerConsumeResult {
  success: boolean;
  remainingBalance: number;
  consumed: number;
  monthlyLimit: number;
  error?: ServerConsumeError;
}

/** Free-form context stored on the CreditTransaction ledger row. */
export type CreditLedgerMetadata = Record<string, unknown>;

function hasCreditsAccess(record: BillingUserRecord): boolean {
  if (record.tier === 'free') return true;
  return hasActiveSubscriptionAccess(record);
}

/**
 * Check-and-Deduct credit transaction.
 *
 * Structured in two phases to minimise the time a database row lock is held:
 *
 *   Phase 1 — OUTSIDE any transaction (milliseconds to seconds):
 *     • Provision the billing account if it doesn't exist.
 *     • Apply the rolling refill for free-tier users and persist it.
 *     • Do a fast pre-flight check — bail early if credits are clearly insufficient.
 *     These ops are slow / conditional and must NOT hold a lock.
 *
 *   Phase 2 — ONE conditional UPDATE (single round trip):
 *     • `SET consumed = consumed + cost WHERE consumed + cost <= creditsPoolLimit`.
 *     • The check and the debit are a single atomic statement, so concurrent
 *       requests serialize on the row and can never overspend the pool.
 *     The row lock lives for one statement, never for the AI call duration.
 *     • The same statement appends a `credit_transactions` ledger row (positive
 *       `cost`) via a data-modifying CTE, so a debit can never commit without
 *       its audit entry, or vice versa.
 *
 * Keeping provisioning/refill outside the critical section avoids connection
 * pool exhaustion ("Unable to start a transaction in the given time").
 */
export async function consumeCreditsServer(
  userId: string,
  action: CreditAction,
  metadata?: CreditLedgerMetadata,
): Promise<ServerConsumeResult> {
  const cost = CREDIT_COSTS[action];

  // ── Phase 1: Provision account + resolve rolling refill (no lock held) ────
  let record: BillingUserRecord;
  try {
    record = await applyRollingRefillPersisted(userId);
  } catch (err) {
    console.error('[consume-credits] failed to provision billing record', err);
    return {
      success: false,
      remainingBalance: 0,
      consumed: 0,
      monthlyLimit: 0,
      error: 'insufficient_credits',
    };
  }

  // Fast pre-flight: reject clearly impossible requests before opening a lock.
  if (!hasCreditsAccess(record)) {
    return {
      success: false,
      remainingBalance: 0,
      consumed: record.consumed,
      monthlyLimit: 0,
      error: 'insufficient_credits',
    };
  }
  if (record.consumed + cost > record.creditsPoolLimit) {
    return {
      success: false,
      remainingBalance: Math.max(0, record.creditsPoolLimit - record.consumed),
      consumed: record.consumed,
      monthlyLimit: record.creditsPoolLimit,
      error: 'insufficient_credits',
    };
  }

  // ── Phase 2: Atomic check-and-deduct (single conditional UPDATE) ───────
  // The balance check and the debit happen in ONE statement. PostgreSQL takes
  // the row lock for the UPDATE and re-evaluates the WHERE clause against the
  // latest committed row, so concurrent debits serialize and can never push
  // `consumed` past `creditsPoolLimit`. Zero rows updated ⇒ insufficient credits.
  const ledgerMetadata = JSON.stringify({ kind: 'debit', ...metadata });
  const debited = await prisma.$queryRaw<
    Array<{ consumed: number; creditsPoolLimit: number }>
  >`
    WITH debited AS (
      UPDATE "billing_accounts"
      SET "consumed" = "consumed" + ${cost}, "updatedAt" = NOW()
      WHERE "userId" = ${userId}
        AND "consumed" + ${cost} <= "creditsPoolLimit"
      RETURNING "id", "consumed", "creditsPoolLimit"
    ),
    ledger AS (
      INSERT INTO "credit_transactions" ("id", "accountId", "action", "cost", "metadata", "createdAt")
      SELECT ${randomUUID()}, "id", ${action}, ${cost}, ${ledgerMetadata}::jsonb, NOW()
      FROM debited
    )
    SELECT "consumed", "creditsPoolLimit" FROM debited
  `;

  const row = debited[0];
  if (!row) {
    // Report the live balance that caused the rejection.
    const live = await prisma.billingAccount.findUnique({
      where: { userId },
      select: { consumed: true, creditsPoolLimit: true },
    });
    const consumed = live?.consumed ?? record.consumed;
    const monthlyLimit = live?.creditsPoolLimit ?? record.creditsPoolLimit;
    return {
      success: false,
      remainingBalance: Math.max(0, monthlyLimit - consumed),
      consumed,
      monthlyLimit,
      error: 'insufficient_credits',
    };
  }

  return {
    success: true,
    remainingBalance: Math.max(0, row.creditsPoolLimit - row.consumed),
    consumed: row.consumed,
    monthlyLimit: row.creditsPoolLimit,
  };
}

/**
 * Refund a previously-debited credit cost.
 *
 * One atomic statement:
 *   1. `prev` locks the billing row (FOR UPDATE) and captures `consumed`.
 *   2. `refunded` decrements it, floored at 0 by GREATEST (e.g. if a period
 *      refill reset `consumed` between debit and refund).
 *   3. A ledger row records the amount ACTUALLY returned as a negative `cost`,
 *      with the requested amount in metadata.
 * Concurrent debits/refunds serialize on the row lock and can't overwrite
 * each other.
 */
export async function refundCreditsServer(
  userId: string,
  action: CreditAction,
  metadata?: CreditLedgerMetadata,
): Promise<void> {
  const cost = CREDIT_COSTS[action];
  const ledgerMetadata = JSON.stringify({ kind: 'refund', requested: cost, ...metadata });

  await prisma.$executeRaw`
    WITH prev AS (
      SELECT "id", "consumed"
      FROM "billing_accounts"
      WHERE "userId" = ${userId}
      FOR UPDATE
    ),
    refunded AS (
      UPDATE "billing_accounts" AS b
      SET "consumed" = GREATEST(0, b."consumed" - ${cost}), "updatedAt" = NOW()
      FROM prev
      WHERE b."id" = prev."id"
      RETURNING b."id", prev."consumed" - b."consumed" AS "amount"
    )
    INSERT INTO "credit_transactions" ("id", "accountId", "action", "cost", "metadata", "createdAt")
    SELECT ${randomUUID()}, "id", ${action}, -"amount", ${ledgerMetadata}::jsonb, NOW()
    FROM refunded
  `;
}
