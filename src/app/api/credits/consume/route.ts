import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';
import { consumeCreditsServer } from '@/lib/billing/consume-credits';
import { billingRecordToStatus } from '@/lib/billing/grant-tier';
import { getBillingUser } from '@/lib/billing/store';
import { CREDIT_ACTIONS, type CreditAction } from '@/types';

export const runtime = 'nodejs';

function isCreditAction(value: unknown): value is CreditAction {
  return typeof value === 'string' && (CREDIT_ACTIONS as readonly string[]).includes(value);
}

export async function POST(request: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const rateLimited = await enforceApiRateLimit('creditsConsume', userId);
  if (rateLimited) {
    return rateLimited;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const action = (body as { action?: unknown })?.action;
  if (!isCreditAction(action)) {
    return NextResponse.json({ error: 'Invalid credit action' }, { status: 400 });
  }

  const result = await consumeCreditsServer(userId, action, { source: 'api' });

  if (!result.success) {
    return NextResponse.json(
      {
        success: false,
        error: result.error ?? 'insufficient_credits',
        remainingBalance: result.remainingBalance,
      },
      { status: 402 },
    );
  }

  const record = await getBillingUser(userId);
  const billing = record ? billingRecordToStatus(record) : null;

  return NextResponse.json({
    success: true,
    remainingBalance: result.remainingBalance,
    consumed: result.consumed,
    monthlyLimit: result.monthlyLimit,
    billing,
  });
}
