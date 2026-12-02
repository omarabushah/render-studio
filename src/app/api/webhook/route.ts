import { NextResponse } from 'next/server';
import { grantTierToUser, renewSubscriptionCredits } from '@/lib/billing/grant-tier';
import { verifyRenewalPayload } from '@/lib/billing/renewal-verify';
import { verifyPendingHandshakeForNotify } from '@/lib/billing/verify-pending-handshake';
import {
  getPendingTransaction,
  updatePendingTransactionStatus,
} from '@/lib/billing/pending-transactions';
import { myidEventKey, renewalEventKey } from '@/lib/billing/store';
import { claimWebhookEvent } from '@/lib/billing/webhook-claim';
import { getTierPaymentAmount, isPaidTier } from '@/lib/billing/prices';
import {
  getNotifyAmount,
  getNotifyRecurSum,
  getNotifyTransactionId,
  getTranzilaStoTerminalId,
  isTranzilaPaymentSuccessful,
  isTranzilaSubscriptionRenewal,
  parseTranzilaNotifyRaw,
  verifyTranzilaNotifySupplier,
  type TranzilaNotifyPayload,
} from '@/lib/tranzila/notify';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';
import { isValidStoTerminalId } from '@/lib/security/sto-terminal-id';
import {
  isTranzilaPayloadSignatureConfigured,
  isWebhookAuthConfigured,
  verifyTranzilaPayloadSignature,
  verifyWebhookAuth,
} from '@/lib/tranzila/webhook-auth';
import { buildRateLimitKey } from '@/lib/security/request-context';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { RATE_LIMITS } from '@/lib/security/limits';
import type { SubscriptionTier } from '@/types';

export const runtime = 'nodejs';

function safeNotifyLog(fields: Record<string, unknown>): void {
  console.log('[tranzila webhook]', fields);
}

function getCardToken(payload: TranzilaNotifyPayload): string | null {
  return payload.TranzilaTK ?? payload.tranzilatk ?? null;
}

type NotifyHandlerResult = { handled: boolean; reason?: string; type?: string };

function resolveWebhookEventId(
  payload: TranzilaNotifyPayload,
  isRenewal: boolean,
): string | null {
  if (isRenewal) {
    const index = (payload.index ?? payload.Index ?? '').trim();
    if (!index) {
      return null;
    }
    return renewalEventKey(index);
  }

  const myid = getNotifyTransactionId(payload)?.trim();
  if (!myid) {
    return null;
  }
  return myidEventKey(myid);
}

async function handleInitialSubscription(
  payload: TranzilaNotifyPayload,
): Promise<NotifyHandlerResult> {
  const myid = getNotifyTransactionId(payload)?.trim();
  if (!myid) {
    return { handled: false, reason: 'missing_myid' };
  }

  const pending = await getPendingTransaction(myid);
  if (!pending) {
    return { handled: false, reason: 'unknown_transaction' };
  }

  if (pending.status === 'completed') {
    return { handled: true, type: 'initial_subscription', reason: 'myid_already_processed' };
  }

  const handshakeCheck = verifyPendingHandshakeForNotify(pending, payload);
  if (!handshakeCheck.ok) {
    return { handled: false, reason: handshakeCheck.reason };
  }

  const notifyAmount = getNotifyRecurSum(payload) ?? getNotifyAmount(payload);
  if (notifyAmount !== null && Math.abs(notifyAmount - pending.sum) > 0.01) {
    return { handled: false, reason: 'amount_mismatch' };
  }

  const stoTerminalId = getTranzilaStoTerminalId(payload);
  if (!isValidStoTerminalId(stoTerminalId)) {
    return { handled: false, reason: 'invalid_sto_terminal_id' };
  }

  const tier: SubscriptionTier = isPaidTier(pending.tier) ? pending.tier : 'pro';
  const confirmationCode = payload.ConfirmationCode ?? payload.confirmationcode ?? null;

  const { granted, record } = await grantTierToUser(pending.userId, tier, {
    paymentTransactionId: myid,
    paymentConfirmationCode: confirmationCode,
    tranzilaTerminalId: stoTerminalId,
    tranzilaCardToken: getCardToken(payload),
  });

  await updatePendingTransactionStatus(myid, 'completed');

  safeNotifyLog({
    event: 'initial_subscription_granted',
    myid,
    userId: pending.userId,
    tier: record.tier,
    granted,
    consumed: record.consumed,
    creditsPoolLimit: record.creditsPoolLimit,
  });

  return {
    handled: true,
    type: 'initial_subscription',
    reason: granted ? undefined : 'already_granted',
  };
}

async function handleSubscriptionRenewal(
  payload: TranzilaNotifyPayload,
): Promise<NotifyHandlerResult> {
  const verification = await verifyRenewalPayload(payload);
  if (!verification.ok) {
    safeNotifyLog({
      event: 'renewal_rejected',
      reason: verification.reason,
    });
    return { handled: false, reason: verification.reason };
  }

  const { user, terminalId } = verification;
  const index = (payload.index ?? payload.Index ?? '').trim();

  const { renewed, record } = await renewSubscriptionCredits(user.userId, {
    paymentTransactionId: index || null,
    paymentConfirmationCode: payload.ConfirmationCode ?? payload.confirmationcode ?? null,
    tranzilaTerminalId: terminalId,
    tranzilaCardToken: getCardToken(payload),
  });

  safeNotifyLog({
    event: 'subscription_renewal',
    userId: user.userId,
    renewed,
    consumed: record.consumed,
    subscriptionStatus: record.subscriptionStatus,
    creditsPoolLimit: record.creditsPoolLimit,
  });

  return { handled: true, type: 'subscription_renewal' };
}

async function handleTranzilaNotify(
  payload: TranzilaNotifyPayload,
): Promise<NotifyHandlerResult> {
  if (!verifyTranzilaNotifySupplier(payload)) {
    return { handled: false, reason: 'invalid_supplier' };
  }

  if (!isTranzilaPaymentSuccessful(payload)) {
    const myid = getNotifyTransactionId(payload);
    if (myid) {
      await updatePendingTransactionStatus(myid, 'failed');
    }
    return { handled: false, reason: 'payment_not_successful' };
  }

  if (isTranzilaSubscriptionRenewal(payload)) {
    return handleSubscriptionRenewal(payload);
  }

  const myid = getNotifyTransactionId(payload);
  const pending = myid ? await getPendingTransaction(myid) : null;

  if (pending) {
    return handleInitialSubscription(payload);
  }

  if (myid) {
    return { handled: false, reason: 'unknown_myid' };
  }

  return { handled: false, reason: 'unhandled_notify' };
}

export async function POST(request: Request) {
  if (!isWebhookAuthConfigured()) {
    console.error('[tranzila webhook] TRANZILA_WEBHOOK_SECRET is not configured (min 16 chars)');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
  }

  if (!verifyWebhookAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? request.headers.get('x-real-ip')
    ?? 'unknown';
  const webhookKey = buildRateLimitKey('webhook', ip);
  const flood = await checkRateLimit(webhookKey, RATE_LIMITS.webhook, 'webhook');
  if (!flood.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil(flood.retryAfterMs / 1000)) },
      },
    );
  }

  const contentType = request.headers.get('content-type') ?? '';
  const rawBody = await request.text();

  if (isTranzilaPayloadSignatureConfigured() && !verifyTranzilaPayloadSignature(rawBody, request)) {
    return NextResponse.json({ error: 'Invalid payload signature' }, { status: 401 });
  }

  let payload: TranzilaNotifyPayload;

  try {
    payload = parseTranzilaNotifyRaw(rawBody, contentType);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid notify body';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  safeNotifyLog({
    contentType,
    contentLength: rawBody.length,
    myid: payload.myid ?? payload.MyId ?? null,
    response: payload.Response ?? payload.response ?? null,
    index: payload.index ?? payload.Index ?? null,
    recur_transaction: payload.recur_transaction ?? null,
  });

  if (!verifyTranzilaNotifySupplier(payload)) {
    return NextResponse.json({ error: 'Invalid supplier' }, { status: 403 });
  }

  const isRenewal = isTranzilaSubscriptionRenewal(payload);
  const eventId = resolveWebhookEventId(payload, isRenewal);

  if (!eventId) {
    return NextResponse.json(
      { error: isRenewal ? 'Renewal missing index' : 'Payment missing myid' },
      { status: 400 },
    );
  }

  const claimed = await claimWebhookEvent(eventId);
  if (!claimed) {
    return NextResponse.json({
      received: true,
      duplicate: true,
      eventId,
      reason: 'event_already_claimed',
    });
  }

  try {
    const result = await handleTranzilaNotify(payload);

    return NextResponse.json({
      received: true,
      eventId,
      claimed: true,
      ...result,
    });
  } catch (err) {
    console.error('[tranzila webhook] handler failed', {
      eventId,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

export async function GET() {
  return new Response(null, { status: 404 });
}
