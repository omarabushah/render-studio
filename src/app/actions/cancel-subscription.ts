'use server';

import { AuthorizationError, requireRole } from '@/lib/auth/rbac';
import { computePeriodEnd } from '@/lib/billing/period';
import { getBillingUser, setSubscriptionCancelled } from '@/lib/billing/store';
import { enforceActionRateLimit } from '@/lib/security/action-rate-limit';
import { toPublicErrorMessage } from '@/lib/security/public-error';
import { isValidStoTerminalId } from '@/lib/security/sto-terminal-id';
import { cancelTranzilaStandingOrder } from '@/lib/tranzila/api-client';
import { isSubscriptionRenewable } from '@/lib/billing/access';

export type CancelSubscriptionResult =
  | {
      success: true;
      accessUntil: number;
      message: string;
      error?: undefined;
    }
  | { success: false; error: string; accessUntil?: undefined; message?: undefined };

/**
 * Stops future Tranzila recurring charges. User keeps credits until period end.
 */
export async function cancelSubscription(): Promise<CancelSubscriptionResult> {
  try {
    const { userId } = await requireRole('user', 'support', 'admin');

    const rateLimited = await enforceActionRateLimit('cancelSubscription', userId);
    if (rateLimited) {
      return { success: false, error: rateLimited };
    }

    const record = await getBillingUser(userId);
    if (!record || !isSubscriptionRenewable(record)) {
      return { success: false, error: 'No active auto-renewing subscription to cancel' };
    }

    const terminalId = record.tranzilaTerminalId;
    if (!isValidStoTerminalId(terminalId)) {
      return {
        success: false,
        error: 'Subscription cannot be cancelled automatically. Please contact support.',
      };
    }

    const apiResult = await cancelTranzilaStandingOrder(terminalId);
    if (apiResult.error_code !== 0) {
      return {
        success: false,
        error: 'Could not stop recurring billing. Please try again or contact support.',
      };
    }

    const updated = await setSubscriptionCancelled(userId);
    const accessUntil =
      updated?.currentPeriodEnd ?? computePeriodEnd(updated?.lastRefillTimestamp ?? Date.now());

    return {
      success: true,
      accessUntil,
      message: `Subscription cancelled. You keep full access until ${new Date(accessUntil).toLocaleDateString()}.`,
    };
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return { success: false, error: 'Not signed in' };
    }
    return {
      success: false,
      error: toPublicErrorMessage(err, 'Could not cancel subscription. Please try again.'),
    };
  }
}
