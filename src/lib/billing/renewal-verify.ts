import { isValidStoTerminalId } from '@/lib/security/sto-terminal-id';
import { isSubscriptionRenewable } from './access';
import { getTierPaymentAmount, isPaidTier } from './prices';
import { findRenewableUserBySubscriptionTerminalId } from './subscription-lookup';
import type { BillingUserRecord } from './types';
import {
  getNotifyAmount,
  getNotifyRecurSum,
  getTranzilaStoTerminalId,
  type TranzilaNotifyPayload,
} from '@/lib/tranzila/notify';

export type RenewalVerificationResult =
  | { ok: true; user: BillingUserRecord; terminalId: string }
  | { ok: false; reason: string };

/**
 * Renewals must match a stored Tranzila STO terminal id for an active, auto-renewing user.
 * Spoofed benid / userId alone cannot trigger a credit reset.
 */
export async function verifyRenewalPayload(
  payload: TranzilaNotifyPayload,
): Promise<RenewalVerificationResult> {
  const terminalId = getTranzilaStoTerminalId(payload);
  if (!isValidStoTerminalId(terminalId)) {
    return { ok: false, reason: 'missing_terminal_id' };
  }

  const user = await findRenewableUserBySubscriptionTerminalId(terminalId);
  if (!user) {
    return { ok: false, reason: 'subscription_not_renewable' };
  }

  if (!isSubscriptionRenewable(user)) {
    return { ok: false, reason: 'subscription_not_renewable' };
  }

  if (user.tranzilaTerminalId && user.tranzilaTerminalId !== terminalId) {
    return { ok: false, reason: 'terminal_id_mismatch' };
  }

  const expectedAmount = getNotifyRecurSum(payload) ?? getNotifyAmount(payload);
  if (expectedAmount !== null && isPaidTier(user.tier)) {
    const tierAmount = getTierPaymentAmount(user.tier);
    if (Math.abs(expectedAmount - tierAmount) > 0.01) {
      return { ok: false, reason: 'renewal_amount_mismatch' };
    }
  }

  return { ok: true, user, terminalId };
}
