import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';

/**
 * Atomically claims a webhook event via unique primary key (PostgreSQL).
 */
export async function claimWebhookEvent(eventId: string): Promise<boolean> {
  const key = eventId.trim();
  if (!key) {
    return false;
  }

  try {
    await prisma.processedWebhookEvent.create({ data: { id: key } });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return false;
    }
    throw err;
  }
}

export async function releaseWebhookEventClaim(eventId: string): Promise<void> {
  const key = eventId.trim();
  if (!key) {
    return;
  }
  await prisma.processedWebhookEvent.deleteMany({ where: { id: key } });
}
