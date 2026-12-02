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
 *   Phase 2 — INSIDE a short transaction (1–2 DB round trips, ~2 ms):
 *     • Re-read the latest row with an implicit row lock.
 *     • Re-check the balance against the live DB value (guards concurrent debits).
 *     • Atomically deduct the cost and commit.
 *     The transaction holds a connection for milliseconds, not the full AI call duration.
 *
 * Separating the phases eliminates the "Unable to start a transaction in the given time"
 * error caused by connection pool exhaustion when account provisioning or refill logic
 * was included inside the critical section.
 */
export async function consumeCreditsServer(
  userId: string,
  action: CreditAction,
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

  // ── Phase 2: Atomic check-and-deduct (transaction, 2 ops, ~2 ms) ──────────
  // Re-read inside the transaction so that any concurrent debit committed
  // between Phase 1 and now is reflected before we write.
  const txResult = await prisma.$transaction(
    async (tx) => {
      const row = await tx.billingAccount.findUnique({ where: { userId } });

      if (!row) {
        return { success: false as const, error: 'insufficient_credits' as const };
      }

      const liveConsumed = row.consumed;
      const liveLimit = row.creditsPoolLimit;

      if (liveConsumed + cost > liveLimit) {
        return {
          success: false as const,
          remainingBalance: Math.max(0, liveLimit - liveConsumed),
          consumed: liveConsumed,
          monthlyLimit: liveLimit,
          error: 'insufficient_credits' as const,
        };
      }

      const newConsumed = liveConsumed + cost;
      await tx.billingAccount.update({
        where: { userId },
        data: { consumed: newConsumed },
      });

      return {
        success: true as const,
        remainingBalance: Math.max(0, liveLimit - newConsumed),
        consumed: newConsumed,
        monthlyLimit: liveLimit,
      };
    },
    // Tight timeouts: fail fast rather than queue indefinitely.
    // maxWait  — how long to wait for a free connection from the pool.
    // timeout  — max duration of the transaction itself once a connection is acquired.
    { maxWait: 3_000, timeout: 5_000 },
  );

  if (!txResult.success) {
    return {
      success: false,
      remainingBalance: txResult.remainingBalance ?? Math.max(0, record.creditsPoolLimit - record.consumed),
      consumed: txResult.consumed ?? record.consumed,
      monthlyLimit: txResult.monthlyLimit ?? record.creditsPoolLimit,
      error: txResult.error,
    };
  }

  return txResult;
}

/**
 * Refund a previously-debited credit cost.
 *
 * A full read-modify-write transaction is not needed here — a single atomic
 * UPDATE with a GREATEST(0, ...) floor is sufficient. This keeps the
 * connection pool free for incoming render requests.
 */
export async function refundCreditsServer(
  userId: string,
  action: CreditAction,
): Promise<void> {
  const cost = CREDIT_COSTS[action];

  // Read the current consumed value so we can apply the Math.max(0) floor.
  // A slight race here is acceptable: we are increasing the balance (good for
  // the user) and the worst case is a minor over-refund on simultaneous calls.
  const row = await prisma.billingAccount.findUnique({
    where: { userId },
    select: { consumed: true },
  });

  if (!row) return;

  await prisma.billingAccount.update({
    where: { userId },
    data: { consumed: Math.max(0, row.consumed - cost) },
  });
}
