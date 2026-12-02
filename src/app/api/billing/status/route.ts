import { NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/session';
import { applyRollingRefillPersisted } from '@/lib/billing/free-tier';
import { billingRecordToStatus } from '@/lib/billing/grant-tier';

export const runtime = 'nodejs';

/**
 * Current billing status for the signed-in user.
 *
 * Returns the same shape as /api/billing/sync and /api/credits/consume
 * (`billingRecordToStatus`), which CreditContext consumes directly. A
 * brand-new user gets a free-tier billing account provisioned here, and the
 * free-tier rolling refill is applied, so the client always sees an
 * authoritative balance.
 */
export async function GET() {
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

  try {
    const record = await applyRollingRefillPersisted(userId);
    return NextResponse.json(billingRecordToStatus(record));
  } catch (err) {
    console.error('[api/billing/status]', err);
    return NextResponse.json({ error: 'Billing status unavailable' }, { status: 500 });
  }
}
