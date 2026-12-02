import { NextResponse } from 'next/server';
import { linkLegacyBillingToUser } from '@/lib/auth/legacy-billing-link';
import { requireUserId } from '@/lib/auth/session';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const rateLimited = await enforceApiRateLimit('billingSync', userId);
  if (rateLimited) {
    return rateLimited;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const payload = body as { legacyUserId?: unknown; linkToken?: unknown };
  const legacyUserId = payload.legacyUserId;
  const linkToken = payload.linkToken;

  if (typeof legacyUserId !== 'string' || !legacyUserId.trim()) {
    return NextResponse.json({ error: 'legacyUserId is required' }, { status: 400 });
  }
  if (typeof linkToken !== 'string' || !linkToken.trim()) {
    return NextResponse.json({ error: 'linkToken is required' }, { status: 400 });
  }

  const result = await linkLegacyBillingToUser(userId, legacyUserId, linkToken);

  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ success: true, message: result.message });
}
