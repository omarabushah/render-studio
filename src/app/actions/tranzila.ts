'use server';

import { AuthenticationRequiredError } from '@/lib/auth/session';
import { AuthorizationError, requireRole } from '@/lib/auth/rbac';
import { localePathPrefix, getAppOrigin } from '@/lib/app/origin';
import { getTierPaymentAmount, isPaidTier, type PaidTier } from '@/lib/billing/prices';
import {
  bindHandshakeToTransaction,
  createPendingTransaction,
  getPendingTransaction,
} from '@/lib/billing/pending-transactions';
import {
  buildSubscriptionFormFields,
  type TranzilaPaymentFormField,
} from '@/lib/billing/subscription-form';
import { enforceActionRateLimit } from '@/lib/security/action-rate-limit';
import { toPublicErrorMessage } from '@/lib/security/public-error';
import { requestTranzilaHandshakeToken } from '@/lib/tranzila/handshake';
import { getTranzilaPaymentPageUrl } from '@/lib/tranzila/config';
import { TIER_CONFIGS } from '@/types';

export type { TranzilaPaymentFormField };

export type HandshakeTokenResult =
  | { thtk: string; error?: undefined }
  | { thtk?: undefined; error: string };

export type BeginTranzilaCheckoutResult =
  | {
      transactionId: string;
      paymentUrl: string;
      recurSum: number;
      formFields: TranzilaPaymentFormField[];
      error?: undefined;
    }
  | {
      transactionId?: undefined;
      paymentUrl?: undefined;
      recurSum?: undefined;
      formFields?: undefined;
      error: string;
    };

/**
 * Issues a Tranzila thtk bound to a single pending transaction (myid).
 * Amount and tier come from the server-side pending row — never from the client.
 */
export async function createHandshakeToken(
  transactionId: string,
): Promise<HandshakeTokenResult> {
  try {
    const { userId } = await requireRole('user', 'support', 'admin');
    const rateLimited = await enforceActionRateLimit('handshake', userId);
    if (rateLimited) {
      return { error: rateLimited };
    }

    const pending = await getPendingTransaction(transactionId);

    if (!pending || pending.userId !== userId || pending.status !== 'pending') {
      return { error: 'Invalid or expired checkout session' };
    }

    if (pending.thtkBindingHash) {
      return { error: 'Checkout session already secured' };
    }

    const thtk = await requestTranzilaHandshakeToken(pending.sum);
    const bound = await bindHandshakeToTransaction(transactionId, userId, thtk);

    if (!bound) {
      return { error: 'Failed to bind handshake to transaction' };
    }

    return { thtk };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError || err instanceof AuthorizationError) {
      return { error: 'Sign in required to subscribe' };
    }
    return { error: toPublicErrorMessage(err, 'Could not secure checkout. Please try again.') };
  }
}

/**
 * Starts a monthly subscription checkout (Tranzila recurring module — 4_approved).
 * All hosted iframe POST fields include recur_sum, recur_transaction, recur_payments.
 */
export async function beginTranzilaCheckout(
  tier: PaidTier,
  locale: string,
): Promise<BeginTranzilaCheckoutResult> {
  try {
    if (!isPaidTier(tier)) {
      return { error: 'Invalid subscription tier' };
    }

    const { userId } = await requireRole('user', 'support', 'admin');
    const rateLimited = await enforceActionRateLimit('checkoutBegin', userId);
    if (rateLimited) {
      return { error: rateLimited };
    }

    const recurSum = getTierPaymentAmount(tier);
    const transactionId = crypto.randomUUID();

    await createPendingTransaction({
      id: transactionId,
      userId,
      tier,
      sum: recurSum,
      thtk: '',
      thtkBindingHash: null,
    });

    const origin = getAppOrigin();
    const prefix = localePathPrefix(locale);
    const returnBase = `${origin}${prefix}/checkout/return`;

    const formFields = buildSubscriptionFormFields({
      recurSum,
      transactionId,
      userId,
      productDescription: `RenderX ${TIER_CONFIGS[tier].name} monthly subscription`,
      notifyUrl: `${origin}/api/webhook`,
      successUrl: `${returnBase}?txn_id=${transactionId}`,
      failUrl: `${returnBase}?failed=1&txn_id=${transactionId}`,
    });

    return {
      transactionId,
      paymentUrl: getTranzilaPaymentPageUrl(),
      recurSum,
      formFields,
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError || err instanceof AuthorizationError) {
      return { error: 'Sign in required to subscribe' };
    }
    return { error: toPublicErrorMessage(err, 'Could not start checkout. Please try again.') };
  }
}

/** @deprecated Use beginTranzilaCheckout + createHandshakeToken(transactionId) */
export async function createTranzilaPayment(
  tier: PaidTier,
  locale: string,
): Promise<
  | {
      paymentUrl: string;
      fields: TranzilaPaymentFormField[];
      transactionId: string;
      error?: undefined;
    }
  | { paymentUrl?: undefined; fields?: undefined; transactionId?: undefined; error: string }
> {
  const session = await beginTranzilaCheckout(tier, locale);
  if (session.error || !session.formFields) {
    return { error: session.error ?? 'Checkout failed' };
  }

  const token = await createHandshakeToken(session.transactionId);
  if (token.error || !token.thtk) {
    return { error: token.error ?? 'Handshake failed' };
  }

  return {
    paymentUrl: session.paymentUrl,
    transactionId: session.transactionId,
    fields: [{ name: 'thtk', value: token.thtk }, ...session.formFields],
  };
}
