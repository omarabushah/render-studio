import { NextResponse } from 'next/server';
import { billingRecordToStatus } from '@/lib/billing/grant-tier';
import { hasActiveSubscriptionAccess } from '@/lib/billing/access';
import { getBillingUser } from '@/lib/billing/store';
import { getPendingTransaction } from '@/lib/billing/pending-transactions';
import { getUserId } from '@/lib/auth/session';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';

export const runtime = 'nodejs';

/**
 * Poll billing state after Tranzila return. Credits are granted only via /api/webhook.
 */
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  const rateLimited = await enforceApiRateLimit('billingSync', userId);
  if (rateLimited) {
    return rateLimited;
  }

  let transactionId: string | undefined;
  try {
    const body = (await request.json()) as { transactionId?: string; sessionId?: string };
    transactionId = body.transactionId ?? body.sessionId;
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const record = await getBillingUser(userId);
  if (record && hasActiveSubscriptionAccess(record)) {
    if (
      !transactionId ||
      record.paymentTransactionId === transactionId ||
      record.lastCheckoutSessionId === transactionId
    ) {
      return NextResponse.json(billingRecordToStatus(record));
    }
  }

  if (transactionId) {
    const pending = await getPendingTransaction(transactionId);
    if (pending && pending.userId !== userId) {
      return NextResponse.json({ error: 'Transaction does not belong to this user' }, { status: 403 });
    }
    if (pending?.status === 'completed' && record) {
      return NextResponse.json(billingRecordToStatus(record));
    }
    if (pending?.status === 'pending') {
      return NextResponse.json(
        { error: 'Payment confirmation pending', status: 'pending' },
        { status: 202 },
      );
    }
  }

  if (record && hasActiveSubscriptionAccess(record)) {
    return NextResponse.json(billingRecordToStatus(record));
  }

  return NextResponse.json({ error: 'Billing not active yet' }, { status: 202 });
}
