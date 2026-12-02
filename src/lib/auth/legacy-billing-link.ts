import { prisma } from '@/lib/db';
import { billingRowToRecord, recordToBillingUpdate } from '@/lib/billing/db-mappers';
import { isPaidTier } from '@/lib/billing/prices';
import type { BillingUserRecord } from '@/lib/billing/types';
import { verifyLegacyLinkToken } from '@/lib/auth/legacy-link-token';

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type LegacyLinkResult =
  | { success: true; message: string }
  | { success: false; error: string };

function pickMergedBilling(
  current: BillingUserRecord | null,
  legacy: BillingUserRecord,
  targetUserId: string,
): BillingUserRecord {
  if (!current) {
    return { ...legacy, userId: targetUserId };
  }

  const legacyPaid = isPaidTier(legacy.tier);
  const currentPaid = isPaidTier(current.tier);

  if (legacyPaid && !currentPaid) {
    return { ...legacy, userId: targetUserId };
  }

  if (legacyPaid && currentPaid) {
    const legacyBalance = legacy.creditsPoolLimit - legacy.consumed;
    const currentBalance = current.creditsPoolLimit - current.consumed;
    if (legacyBalance >= currentBalance) {
      return { ...legacy, userId: targetUserId };
    }
  }

  return { ...current, userId: targetUserId };
}

/**
 * Moves billing + pending checkouts from a migrated legacy user id to the signed-in user.
 */
export async function linkLegacyBillingToUser(
  currentUserId: string,
  legacyUserId: string,
  linkToken: string,
): Promise<LegacyLinkResult> {
  const legacyId = legacyUserId.trim();
  const currentId = currentUserId.trim();
  const token = linkToken.trim();

  if (!UUID_V4_RE.test(legacyId)) {
    return { success: false, error: 'Invalid legacy account ID format' };
  }

  if (!token) {
    return { success: false, error: 'Link token is required' };
  }

  try {
    if (!verifyLegacyLinkToken(legacyId, token)) {
      return { success: false, error: 'Invalid link token for this legacy account' };
    }
  } catch {
    return { success: false, error: 'Legacy linking is not configured on the server' };
  }

  if (legacyId === currentId) {
    return { success: true, message: 'Accounts are already the same' };
  }

  const existingLink = await prisma.legacyBillingLink.findUnique({
    where: { legacyUserId: legacyId },
  });
  if (existingLink && existingLink.linkedToUserId !== currentId) {
    return { success: false, error: 'This legacy account was already linked to another user' };
  }

  const legacyUser = await prisma.user.findUnique({ where: { id: legacyId } });
  if (!legacyUser) {
    return { success: false, error: 'Legacy account not found' };
  }

  const legacyBilling = await prisma.billingAccount.findUnique({
    where: { userId: legacyId },
  });
  if (!legacyBilling) {
    return { success: false, error: 'No billing data found for this legacy account' };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const currentBilling = await tx.billingAccount.findUnique({
        where: { userId: currentId },
      });

      const legacyRecord = billingRowToRecord(legacyBilling);
      const currentRecord = currentBilling
        ? billingRowToRecord(currentBilling)
        : null;

      const merged = pickMergedBilling(currentRecord, legacyRecord, currentId);
      merged.updatedAt = Date.now();

      const data = recordToBillingUpdate(merged);
      await tx.billingAccount.upsert({
        where: { userId: currentId },
        create: data,
        update: data,
      });

      await tx.billingAccount.deleteMany({ where: { userId: legacyId } });

      await tx.pendingTransaction.updateMany({
        where: { userId: legacyId },
        data: { userId: currentId },
      });

      await tx.legacyBillingLink.upsert({
        where: { legacyUserId: legacyId },
        create: {
          legacyUserId: legacyId,
          linkedToUserId: currentId,
        },
        update: { linkedToUserId: currentId },
      });

      const legacyHasOAuth = await tx.account.count({ where: { userId: legacyId } });
      if (legacyHasOAuth === 0) {
        await tx.user.delete({ where: { id: legacyId } }).catch(() => {});
      }
    });

    return {
      success: true,
      message: 'Legacy billing linked successfully. Refresh to see updated credits.',
    };
  } catch (err) {
    console.error('[legacy-billing-link]', err);
    return { success: false, error: 'Failed to link legacy account' };
  }
}

export function parseLegacyIdFromMigratedEmail(
  email: string | null | undefined,
): string | null {
  if (!email) {
    return null;
  }
  const match = email.match(/^migrated\+([^@]+)@legacy\.renderx\.local$/i);
  return match?.[1] ?? null;
}
