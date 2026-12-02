'use server';

import { AuthorizationError, requireRole } from '@/lib/auth/rbac';
import { AuthenticationRequiredError } from '@/lib/auth/session';
import { grantTierToUser } from '@/lib/billing/grant-tier';
import { getTierPaymentAmount, isPaidTier, type PaidTier } from '@/lib/billing/prices';
import { prisma } from '@/lib/prisma';
import {
  capturePayPalCheckoutOrder,
  createPayPalCheckoutOrder,
  extractCaptureDetails,
} from '@/lib/paypal/client';
import { isPayPalConfigured } from '@/lib/paypal/config';
import { enforceActionRateLimit } from '@/lib/security/action-rate-limit';
import { toPublicErrorMessage } from '@/lib/security/public-error';
import { TIER_CONFIGS } from '@/types';

export type CreatePayPalOrderResult =
  | { orderID: string; error?: undefined }
  | { orderID?: undefined; error: string };

export type CapturePayPalOrderResult =
  | {
      success: true;
      tier: PaidTier;
      granted: boolean;
      message: string;
      error?: undefined;
    }
  | { success: false; error: string; message?: undefined; tier?: undefined; granted?: undefined };

function assertPayPalReady(): void {
  if (!isPayPalConfigured()) {
    throw new Error('PayPal is not configured on the server');
  }
}

/**
 * Creates a PayPal order via REST API (server-only). Returns orderID for the JS SDK button.
 */
export async function createPayPalOrder(tier: PaidTier): Promise<CreatePayPalOrderResult> {
  try {
    assertPayPalReady();

    if (!isPaidTier(tier)) {
      return { error: 'Invalid subscription tier' };
    }

    const { userId } = await requireRole('user', 'support', 'admin');
    const rateLimited = await enforceActionRateLimit('paypalCreate', userId);
    if (rateLimited) {
      return { error: rateLimited };
    }

    const amountUsd = getTierPaymentAmount(tier);
    const tierName = TIER_CONFIGS[tier].name;

    const pending = await prisma.payPalOrder.create({
      data: {
        userId,
        tier,
        amountUsd,
        currency: 'USD',
        status: 'pending',
        paypalOrderId: `pending-${crypto.randomUUID()}`,
      },
    });

    let paypalOrder;
    try {
      paypalOrder = await createPayPalCheckoutOrder({
        amountUsd,
        customId: pending.id,
        description: `RenderX ${tierName} subscription (1 month)`,
      });
    } catch (err) {
      await prisma.payPalOrder.delete({ where: { id: pending.id } }).catch(() => {});
      throw err;
    }

    await prisma.payPalOrder.update({
      where: { id: pending.id },
      data: {
        paypalOrderId: paypalOrder.id,
        status: 'created',
      },
    });

    return { orderID: paypalOrder.id };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError || err instanceof AuthorizationError) {
      return { error: 'Sign in required to subscribe' };
    }
    return { error: toPublicErrorMessage(err, 'Could not create PayPal order. Please try again.') };
  }
}

/**
 * Captures an approved PayPal order, verifies DB ownership/amount, grants tier atomically.
 */
export async function capturePayPalOrder(
  paypalOrderId: string,
): Promise<CapturePayPalOrderResult> {
  try {
    assertPayPalReady();

    const orderId = paypalOrderId?.trim();
    if (!orderId) {
      return { success: false, error: 'Missing PayPal order ID' };
    }

    const { userId } = await requireRole('user', 'support', 'admin');
    const rateLimited = await enforceActionRateLimit('paypalCapture', userId);
    if (rateLimited) {
      return { success: false, error: rateLimited };
    }

    const existing = await prisma.payPalOrder.findUnique({
      where: { paypalOrderId: orderId },
    });

    if (!existing) {
      return { success: false, error: 'Unknown PayPal order' };
    }

    if (existing.userId !== userId) {
      return { success: false, error: 'This PayPal order does not belong to your account' };
    }

    if (!isPaidTier(existing.tier)) {
      return { success: false, error: 'Invalid tier on stored order' };
    }

    const tier = existing.tier as PaidTier;

    if (existing.status === 'captured') {
      return {
        success: true,
        tier,
        granted: false,
        message: 'Payment already processed. Your subscription is active.',
      };
    }

    const captureResult = await capturePayPalCheckoutOrder(orderId);
    const details = extractCaptureDetails(captureResult);

    if (details.customId && details.customId !== existing.id) {
      return { success: false, error: 'PayPal order verification failed' };
    }

    const expectedAmount = Number(existing.amountUsd);
    if (Math.abs(details.amountUsd - expectedAmount) > 0.01) {
      return { success: false, error: 'PayPal payment amount mismatch' };
    }

    const lock = await prisma.payPalOrder.updateMany({
      where: {
        id: existing.id,
        userId,
        status: { in: ['created', 'approved', 'pending', 'capturing'] },
      },
      data: {
        status: 'capturing',
        captureId: details.captureId,
      },
    });

    if (lock.count === 0) {
      const row = await prisma.payPalOrder.findUnique({ where: { id: existing.id } });
      if (row?.status === 'captured') {
        return {
          success: true,
          tier,
          granted: false,
          message: 'Payment already processed. Your subscription is active.',
        };
      }
      return { success: false, error: 'Could not lock order for fulfillment' };
    }

    const { granted } = await grantTierToUser(userId, tier, {
      paymentTransactionId: orderId,
      paymentConfirmationCode: details.captureId,
      checkoutSessionId: existing.id,
    });

    await prisma.payPalOrder.update({
      where: { id: existing.id },
      data: { status: 'captured', captureId: details.captureId },
    });

    return {
      success: true,
      tier,
      granted,
      message: granted
        ? `Subscribed to ${TIER_CONFIGS[tier].name}. Credits are ready to use.`
        : 'Subscription confirmed. Credits are ready to use.',
    };
  } catch (err) {
    if (err instanceof AuthenticationRequiredError || err instanceof AuthorizationError) {
      return { success: false, error: 'Sign in required' };
    }
    return {
      success: false,
      error: toPublicErrorMessage(err, 'Could not complete PayPal payment. Please contact support.'),
    };
  }
}
