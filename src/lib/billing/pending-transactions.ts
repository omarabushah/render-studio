import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { computeHandshakeBinding } from './handshake-binding';
import { pendingRowToModel } from './db-mappers';
import type { PaidTier } from './prices';

export type PendingTransactionStatus = 'pending' | 'completed' | 'failed';

export interface PendingTransaction {
  id: string;
  userId: string;
  tier: PaidTier;
  sum: number;
  /** @deprecated Legacy field — use thtkBindingHash */
  thtk: string;
  thtkBindingHash?: string | null;
  status: PendingTransactionStatus;
  createdAt: number;
}

export async function createPendingTransaction(
  input: Omit<PendingTransaction, 'status' | 'createdAt'>,
): Promise<PendingTransaction> {
  const row = await prisma.pendingTransaction.create({
    data: {
      id: input.id,
      userId: input.userId,
      tier: input.tier,
      sum: new Prisma.Decimal(input.sum),
      thtkBindingHash: input.thtkBindingHash ?? null,
      status: 'pending',
    },
  });
  return pendingRowToModel(row);
}

export async function getPendingTransaction(
  id: string,
): Promise<PendingTransaction | null> {
  const row = await prisma.pendingTransaction.findUnique({ where: { id } });
  return row ? pendingRowToModel(row) : null;
}

export async function updatePendingTransactionStatus(
  id: string,
  status: PendingTransactionStatus,
): Promise<PendingTransaction | null> {
  try {
    const row = await prisma.pendingTransaction.update({
      where: { id },
      data: { status },
    });
    return pendingRowToModel(row);
  } catch {
    return null;
  }
}

export async function bindHandshakeToTransaction(
  transactionId: string,
  userId: string,
  thtk: string,
): Promise<boolean> {
  const existing = await prisma.pendingTransaction.findUnique({
    where: { id: transactionId },
  });

  if (
    !existing ||
    existing.userId !== userId ||
    existing.status !== 'pending' ||
    existing.thtkBindingHash
  ) {
    return false;
  }

  const thtkBindingHash = computeHandshakeBinding(transactionId, thtk);
  await prisma.pendingTransaction.update({
    where: { id: transactionId },
    data: { thtkBindingHash },
  });
  return true;
}

export function pendingHasHandshakeBinding(pending: PendingTransaction): boolean {
  return Boolean(pending.thtkBindingHash?.trim());
}
