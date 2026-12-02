'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import {
  type CreditAction,
  type CreditContextValue,
  type CreditState,
  type SubscriptionTier,
  CREDIT_COSTS,
  SUBSCRIPTION_TIERS,
} from '@/types';
import { getCreditPoolLimit } from '@/lib/subscriptions';
import type { ConsumeResult } from '@/types';

const CreditContext = createContext<CreditContextValue | null>(null);

type Action =
  | { type: 'HYDRATE'; payload: CreditState }
  | { type: 'OPTIMISTIC_CONSUME'; cost: number }
  | { type: 'ROLLBACK_CONSUME'; cost: number }
  | { type: 'COMMIT_CONSUME'; newConsumed: number }
  | {
      type: 'SET_TIER';
      tier: SubscriptionTier;
      consumed: number;
      lastRefillTimestamp: number;
    }
  | { type: 'SET_LOADING'; loading: boolean };

interface State extends CreditState {
  isLoading: boolean;
}

function reducer(state: State, action: Action): State {
  // Guard against undefined during the initial render before server data arrives.
  const poolLimit = state.monthlyLimit ?? 0;

  switch (action.type) {
    case 'HYDRATE':
      return { ...state, ...action.payload, isLoading: false };
    case 'OPTIMISTIC_CONSUME': {
      const newConsumed = (state.consumed ?? 0) + (action.cost ?? 0);
      return {
        ...state,
        consumed: newConsumed,
        balance: Math.max(0, poolLimit - newConsumed),
      };
    }
    case 'ROLLBACK_CONSUME': {
      const newConsumed = Math.max(0, (state.consumed ?? 0) - (action.cost ?? 0));
      return {
        ...state,
        consumed: newConsumed,
        balance: Math.max(0, poolLimit - newConsumed),
      };
    }
    case 'COMMIT_CONSUME': {
      const committed = action.newConsumed ?? 0;
      return {
        ...state,
        consumed: committed,
        balance: Math.max(0, poolLimit - committed),
      };
    }
    case 'SET_TIER': {
      const limit = getCreditPoolLimit(action.tier) ?? 0;
      const consumed = action.consumed ?? 0;
      return {
        ...state,
        tier: action.tier,
        monthlyLimit: limit,
        consumed,
        balance: Math.max(0, limit - consumed),
        lastRefillTimestamp: action.lastRefillTimestamp ?? Date.now(),
        transactions: [],
        isLoading: false,
      };
    }
    case 'SET_LOADING':
      return { ...state, isLoading: action.loading };
    default:
      return state;
  }
}

function buildInitialState(): State {
  const poolLimit = getCreditPoolLimit();
  return {
    tier: 'free',
    monthlyLimit: poolLimit,
    consumed: 0,
    balance: poolLimit,
    lastRefillTimestamp: Date.now(),
    transactions: [],
    isLoading: true,
  };
}

interface ServerBillingStatus {
  tier: SubscriptionTier;
  subscriptionStatus: string;
  consumed: number;
  monthlyLimit: number;
  balance: number;
  lastRefillTimestamp: number;
  hasAccess?: boolean;
  autoRenew?: boolean;
  currentPeriodEnd?: number | null;
}

async function fetchServerBilling(
  transactionId?: string,
): Promise<ServerBillingStatus | null> {
  try {
    if (transactionId) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const syncRes = await fetch('/api/billing/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transactionId }),
        });
        if (syncRes.ok) {
          return (await syncRes.json()) as ServerBillingStatus;
        }
        if (syncRes.status !== 202) {
          break;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    }

    const res = await fetch('/api/billing/status');
    if (!res.ok) return null;
    return (await res.json()) as ServerBillingStatus;
  } catch {
    return null;
  }
}

/**
 * Guard against a server response carrying a tier the client doesn't know
 * (e.g. a casing mismatch). Components index TIER_CONFIGS by tier, so an
 * unknown value would crash every page; fall back to the free tier instead.
 */
function normalizeTier(tier: unknown): SubscriptionTier {
  return typeof tier === 'string' &&
    (SUBSCRIPTION_TIERS as readonly string[]).includes(tier)
    ? (tier as SubscriptionTier)
    : 'free';
}

function applyBillingToState(
  billing: ServerBillingStatus,
  dispatch: React.Dispatch<Action>,
): void {
  dispatch({
    type: 'SET_TIER',
    tier: normalizeTier(billing.tier),
    consumed: billing.consumed ?? 0,
    lastRefillTimestamp: billing.lastRefillTimestamp ?? Date.now(),
  });
}

export function CreditProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, buildInitialState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const applyServerBilling = useCallback((billing: ServerBillingStatus) => {
    if (billing.hasAccess === false) {
      return;
    }
    applyBillingToState(billing, dispatch);
  }, []);

  const syncBillingFromServer = useCallback(async (transactionId?: string) => {
    const billing = await fetchServerBilling(transactionId);
    if (billing) {
      applyServerBilling(billing);
    }
  }, [applyServerBilling]);

  useEffect(() => {
    void fetchServerBilling().then((billing) => {
      if (billing) {
        applyServerBilling(billing);
        return;
      }
      dispatch({
        type: 'HYDRATE',
        payload: {
          tier: 'free',
          monthlyLimit: getCreditPoolLimit('free'),
          consumed: 0,
          balance: getCreditPoolLimit('free'),
          lastRefillTimestamp: Date.now(),
          transactions: [],
        },
      });
    });
  }, [applyServerBilling]);

  const consumeCredits = useCallback(
    async (action: CreditAction, _metadata?: Record<string, unknown>): Promise<ConsumeResult> => {
      const cost = CREDIT_COSTS[action];
      dispatch({ type: 'OPTIMISTIC_CONSUME', cost });

      try {
        const res = await fetch('/api/credits/consume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ action }),
        });

        const body = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          remainingBalance?: number;
          error?: string;
          billing?: ServerBillingStatus;
        };

        if (!res.ok || !body.success) {
          dispatch({ type: 'ROLLBACK_CONSUME', cost });
          if (body.billing) {
            applyBillingToState(body.billing, dispatch);
          }
          return {
            success: false,
            remainingBalance: body.remainingBalance ?? stateRef.current.balance,
            error: res.status === 402 ? 'insufficient_credits' : 'service_error',
          };
        }

        if (body.billing) {
          applyBillingToState(body.billing, dispatch);
        } else {
          dispatch({ type: 'COMMIT_CONSUME', newConsumed: stateRef.current.consumed });
        }

        return {
          success: true,
          remainingBalance: body.remainingBalance ?? stateRef.current.balance,
        };
      } catch {
        dispatch({ type: 'ROLLBACK_CONSUME', cost });
        return {
          success: false,
          remainingBalance: stateRef.current.balance,
          error: 'service_error',
        };
      }
    },
    [],
  );

  const canAfford = useCallback(
    (action: CreditAction) => state.balance >= CREDIT_COSTS[action],
    [state.balance],
  );

  const getActionCost = useCallback((action: CreditAction) => CREDIT_COSTS[action], []);

  const value = useMemo<CreditContextValue>(
    () => ({
      ...state,
      consumeCredits,
      syncBillingFromServer,
      canAfford,
      getActionCost,
    }),
    [state, consumeCredits, syncBillingFromServer, canAfford, getActionCost],
  );

  return <CreditContext.Provider value={value}>{children}</CreditContext.Provider>;
}

export function useCredits(): CreditContextValue {
  const ctx = useContext(CreditContext);
  if (!ctx) {
    throw new Error('useCredits must be used within a <CreditProvider>');
  }
  return ctx;
}
