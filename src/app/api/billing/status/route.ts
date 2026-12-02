import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth/auth-options';
import { prisma } from '@/lib/prisma';

// Returned whenever the real values cannot be determined.
const FALLBACK = { tier: 'Free', credits: 0 } as const;

export async function GET() {
  try {
    // ── Auth check ───────────────────────────────────────────────────────
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      return NextResponse.json(FALLBACK, { status: 401 });
    }

    // ── DB lookup ────────────────────────────────────────────────────────
    // Join User → BillingAccount via the `billing` relation.
    // Only fetch the three columns needed to compute tier + remaining credits.
    //
    //  Schema (BillingAccount):
    //    tier             String          — subscription tier name
    //    creditsPoolLimit Int @default(0) — total credits allocated for the period
    //    consumed         Int @default(0) — credits spent so far
    //
    //  Remaining balance = creditsPoolLimit - consumed
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
      select: {
        billing: {
          select: {
            tier: true,
            creditsPoolLimit: true,
            consumed: true,
          },
        },
      },
    });

    // No user row or no billing account yet (e.g. brand-new sign-up) → fallback
    if (!user?.billing) {
      return NextResponse.json(FALLBACK);
    }

    const { tier, creditsPoolLimit, consumed } = user.billing;

    return NextResponse.json({
      tier: tier ?? 'Free',
      credits: Math.max(0, (creditsPoolLimit ?? 0) - (consumed ?? 0)),
    });
  } catch (err) {
    console.error('[api/billing/status]', err);
    // Return the safe fallback so callers always get a parseable response.
    return NextResponse.json(FALLBACK, { status: 500 });
  }
}
