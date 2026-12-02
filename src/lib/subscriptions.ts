/**
 * Credit helpers. Tier and balance are authoritative on the server — do not persist
 * them in localStorage (removed for security).
 */
import {
  type SubscriptionTier,
  type CreditAction,
  type CreditTransaction,
  type ConsumeResult,
  CREDIT_COSTS,
  TIER_CONFIGS,
} from '@/types';

/** Rolling refill window: 24 hours in milliseconds */
export const REFILL_INTERVAL_MS = 86_400_000;

/** Credits granted on each rolling refill */
export const ROLLING_REFILL_CREDITS = 500;

const STORAGE_KEY = 'renderx_credit_state_v3';

const MOCK_LATENCY_MS = 350;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Persistence ──────────────────────────────────────────────────────────────

export interface PersistedCreditData {
  tier: SubscriptionTier;
  consumed: number;
  /** Unix ms when credits were last refilled */
  lastRefillTimestamp: number;
  transactions: CreditTransaction[];
}

function migratePersistedData(raw: unknown): PersistedCreditData {
  const o = raw as Record<string, unknown>;
  const tier = (o.tier as SubscriptionTier) ?? 'free';
  const consumed = typeof o.consumed === 'number' ? o.consumed : 0;
  const transactions = Array.isArray(o.transactions)
    ? (o.transactions as CreditTransaction[])
    : [];

  let lastRefillTimestamp = Date.now();
  if (typeof o.lastRefillTimestamp === 'number') {
    lastRefillTimestamp = o.lastRefillTimestamp;
  } else if (typeof o.resetDate === 'number') {
    // Legacy monthly resetDate — start fresh rolling window from now
    lastRefillTimestamp = Date.now();
  }

  return { tier, consumed, lastRefillTimestamp, transactions };
}

function buildDefaultData(tier: SubscriptionTier): PersistedCreditData {
  return {
    tier,
    consumed: 0,
    lastRefillTimestamp: Date.now(),
    transactions: [],
  };
}

/**
 * If 24h+ elapsed since last refill, reset consumed to 0 and stamp a new refill time.
 * Returns whether a refill was applied.
 */
export function applyRollingRefillIfDue(
  data: PersistedCreditData,
): { data: PersistedCreditData; refilled: boolean } {
  const timePassed = Date.now() - data.lastRefillTimestamp;

  if (timePassed < REFILL_INTERVAL_MS) {
    return { data, refilled: false };
  }

  return {
    data: {
      ...data,
      consumed: 0,
      lastRefillTimestamp: Date.now(),
    },
    refilled: true,
  };
}

/** @deprecated Billing state is server-only; returns safe defaults. */
export function hydrateCreditData(): PersistedCreditData {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  return buildDefaultData('free');
}

/** @deprecated */
export function loadCreditData(): PersistedCreditData {
  return hydrateCreditData();
}

/** @deprecated No-op — tier/credits must not be stored client-side. */
export function saveCreditData(_data: PersistedCreditData): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}

/** Free tier uses rolling 24h pool; paid tiers use their plan credit allowance. */
export function getCreditPoolLimit(tier: SubscriptionTier = 'free'): number {
  if (tier === 'free') {
    return ROLLING_REFILL_CREDITS;
  }
  return TIER_CONFIGS[tier].monthlyCredits;
}

export function isPaidActiveTier(tier: SubscriptionTier): boolean {
  return tier !== 'free';
}

export function msUntilNextRefill(lastRefillTimestamp: number): number {
  const nextRefillAt = lastRefillTimestamp + REFILL_INTERVAL_MS;
  return Math.max(0, nextRefillAt - Date.now());
}

// ─── Credit Operations ────────────────────────────────────────────────────────

export async function apiConsumeCredits(
  action: CreditAction,
  currentConsumed: number,
  poolLimit: number,
  metadata?: Record<string, unknown>,
): Promise<{ newConsumed: number; transaction: CreditTransaction } & ConsumeResult> {
  await delay(MOCK_LATENCY_MS);

  const cost = CREDIT_COSTS[action];
  const projectedConsumed = currentConsumed + cost;

  if (projectedConsumed > poolLimit) {
    return {
      success: false,
      remainingBalance: poolLimit - currentConsumed,
      error: 'insufficient_credits',
      newConsumed: currentConsumed,
      transaction: buildTransaction(action, cost, metadata),
    };
  }

  const transaction = buildTransaction(action, cost, metadata);
  return {
    success: true,
    remainingBalance: poolLimit - projectedConsumed,
    newConsumed: projectedConsumed,
    transaction,
  };
}

function buildTransaction(
  action: CreditAction,
  cost: number,
  metadata?: Record<string, unknown>,
): CreditTransaction {
  return {
    id: crypto.randomUUID(),
    action,
    cost,
    timestamp: Date.now(),
    metadata,
  };
}

// ─── Tier Upgrade (server-only via Tranzila webhook) ─────────────────────────

export async function apiUpgradeTier(
  _tier: SubscriptionTier,
): Promise<{ success: boolean; newData: PersistedCreditData }> {
  return { success: false, newData: buildDefaultData('free') };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function computeBalance(poolLimit: number, consumed: number): number {
  return Math.max(0, poolLimit - consumed);
}

export function getCreditCost(action: CreditAction): number {
  return CREDIT_COSTS[action];
}
