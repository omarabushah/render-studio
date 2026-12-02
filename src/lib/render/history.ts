import { prisma } from '@/lib/prisma';
import type { CreditAction } from '@/types';

export interface RenderHistoryEntry {
  id: string;
  action: string;
  prompt: string;
  style: string;
  roomType: string;
  creativity: number;
  /** match | 1:1 | 4:3 | 16:9 | 4:5 */
  aspectRatio: string;
  hd: boolean;
  predictionId: string | null;
  imageUrl: string | null;
  creditsCost: number;
  status: 'succeeded' | 'failed';
  createdAt: number;
}

export interface SaveRenderHistoryInput {
  userId: string;
  action: CreditAction;
  prompt: string;
  style: string;
  roomType: string;
  creativity: number;
  /** match | 1:1 | 4:3 | 16:9 | 4:5 — defaults to 'match' when absent */
  aspectRatio?: string;
  hd: boolean;
  predictionId: string | null;
  imageUrl: string | null;
  creditsCost: number;
  status: 'succeeded' | 'failed';
}

export async function saveRenderHistory(
  input: SaveRenderHistoryInput,
): Promise<string> {
  const row = await prisma.renderHistory.create({
    data: {
      userId: input.userId,
      action: input.action,
      prompt: input.prompt.slice(0, 4000),
      style: input.style,
      roomType: input.roomType,
      creativity: Math.max(0, Math.min(100, Math.round(input.creativity))),
      aspectRatio: input.aspectRatio ?? 'match',
      hd: input.hd,
      predictionId: input.predictionId,
      imageUrl: input.imageUrl,
      creditsCost: input.creditsCost,
      status: input.status,
    },
    select: { id: true },
  });
  return row.id;
}

function rowToEntry(row: {
  id: string;
  action: string;
  prompt: string;
  style: string;
  roomType: string;
  creativity: number;
  aspectRatio: string;
  hd: boolean;
  predictionId: string | null;
  imageUrl: string | null;
  creditsCost: number;
  status: string;
  createdAt: Date;
}): RenderHistoryEntry {
  return {
    id: row.id,
    action: row.action,
    prompt: row.prompt,
    style: row.style,
    roomType: row.roomType,
    creativity: row.creativity,
    aspectRatio: row.aspectRatio,
    hd: row.hd,
    predictionId: row.predictionId,
    imageUrl: row.imageUrl,
    creditsCost: row.creditsCost,
    status: row.status === 'failed' ? 'failed' : 'succeeded',
    createdAt: row.createdAt.getTime(),
  };
}

export async function listRenderHistory(
  userId: string,
  options?: { limit?: number; cursor?: string },
): Promise<{ entries: RenderHistoryEntry[]; nextCursor: string | null }> {
  const limit = Math.max(1, Math.min(100, options?.limit ?? 24));

  const rows = await prisma.renderHistory.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(options?.cursor
      ? { cursor: { id: options.cursor }, skip: 1 }
      : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return {
    entries: page.map(rowToEntry),
    nextCursor: hasMore ? page[page.length - 1].id : null,
  };
}

export async function countRenderHistory(userId: string): Promise<number> {
  return prisma.renderHistory.count({ where: { userId } });
}

export async function deleteRenderHistoryEntry(
  userId: string,
  entryId: string,
): Promise<boolean> {
  const result = await prisma.renderHistory.deleteMany({
    where: { id: entryId, userId },
  });
  return result.count > 0;
}
