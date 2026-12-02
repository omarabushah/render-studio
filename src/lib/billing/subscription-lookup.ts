import { prisma } from '@/lib/db';
import { isSubscriptionRenewable } from './access';
import { billingRowToRecord } from './db-mappers';
import type { BillingUserRecord } from './types';

export async function findBillingUserBySubscriptionTerminalId(
  terminalId: string,
): Promise<BillingUserRecord | null> {
  const row = await prisma.billingAccount.findFirst({
    where: { tranzilaTerminalId: terminalId },
  });
  return row ? billingRowToRecord(row) : null;
}

export async function findRenewableUserBySubscriptionTerminalId(
  terminalId: string,
): Promise<BillingUserRecord | null> {
  const user = await findBillingUserBySubscriptionTerminalId(terminalId);
  if (user && isSubscriptionRenewable(user)) {
    return user;
  }
  return null;
}

export async function findBillingUserById(userId: string): Promise<BillingUserRecord | null> {
  const row = await prisma.billingAccount.findUnique({ where: { userId } });
  return row ? billingRowToRecord(row) : null;
}
