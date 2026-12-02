'use server';

import { revalidatePath } from 'next/cache';
import { AuthenticationRequiredError, requireUserId } from '@/lib/auth/session';
import { enforceActionRateLimit } from '@/lib/security/action-rate-limit';
import { toPublicErrorMessage } from '@/lib/security/public-error';
import { ReplicateConfigError, ReplicateRunError } from '@/lib/replicate/client';
import {
  RenderPipelineError,
  RENDER_ASPECT_RATIOS,
  runRenderPipeline,
  validateRenderImage,
  type RenderAspectRatio,
} from '@/lib/render/pipeline';
import {
  deleteRenderHistoryEntry,
  listRenderHistory,
  type RenderHistoryEntry,
} from '@/lib/render/history';
import type { RenderRequest, RenderResult } from '@/types';

const VALID_STYLES = new Set<RenderRequest['style']>([
  'photorealistic',
  'sketch',
  'watercolor',
  'minimalist',
]);

const VALID_ROOMS = new Set<RenderRequest['roomType']>([
  'living',
  'bedroom',
  'kitchen',
  'office',
  'exterior',
]);

const VALID_ASPECT_RATIOS = new Set<string>(RENDER_ASPECT_RATIOS);

export type GenerateRenderResult =
  | {
      success: true;
      result: RenderResult & { historyId: string; remainingBalance: number };
      error?: undefined;
    }
  | {
      success: false;
      error: string;
      code:
        | 'UNAUTHORIZED'
        | 'RATE_LIMITED'
        | 'VALIDATION_ERROR'
        | 'INSUFFICIENT_CREDITS'
        | 'CONFIG_ERROR'
        | 'REPLICATE_ERROR'
        | 'INTERNAL_ERROR';
      result?: undefined;
    };

/**
 * Full generation pipeline: auth → rate limit → credit debit → Replicate →
 * RenderHistory persistence. All secrets stay server-side.
 */
export async function generateRenderAction(
  formData: FormData,
): Promise<GenerateRenderResult> {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return { success: false, error: 'Sign in required.', code: 'UNAUTHORIZED' };
    }
    return { success: false, error: 'Sign in required.', code: 'UNAUTHORIZED' };
  }

  const rateLimited = await enforceActionRateLimit('render', userId);
  if (rateLimited) {
    return { success: false, error: rateLimited, code: 'RATE_LIMITED' };
  }

  const prompt = formData.get('prompt')?.toString().trim() ?? '';
  const style = formData.get('style')?.toString() as RenderRequest['style'];
  const roomType = formData.get('roomType')?.toString() as RenderRequest['roomType'];
  const hd = formData.get('hd')?.toString() !== 'false';
  const creativityRaw = Number.parseInt(formData.get('creativity')?.toString() ?? '50', 10);
  const creativity = Number.isFinite(creativityRaw)
    ? Math.max(0, Math.min(100, creativityRaw))
    : 50;

  // Additive field: absent → 'match' (source-image ratio), so pre-existing
  // clients that never send aspectRatio keep the exact prior behavior.
  const aspectRatioField = formData.get('aspectRatio')?.toString();
  const aspectRatio: RenderAspectRatio =
    aspectRatioField === undefined || aspectRatioField === null || aspectRatioField === ''
      ? 'match'
      : (aspectRatioField as RenderAspectRatio);

  if (!prompt) {
    return { success: false, error: 'A prompt is required.', code: 'VALIDATION_ERROR' };
  }
  if (!style || !VALID_STYLES.has(style)) {
    return { success: false, error: 'Invalid render style.', code: 'VALIDATION_ERROR' };
  }
  if (!roomType || !VALID_ROOMS.has(roomType)) {
    return { success: false, error: 'Invalid room type.', code: 'VALIDATION_ERROR' };
  }
  if (!VALID_ASPECT_RATIOS.has(aspectRatio)) {
    return { success: false, error: 'Invalid aspect ratio.', code: 'VALIDATION_ERROR' };
  }

  let image: File;
  try {
    image = validateRenderImage(formData.get('image'));
  } catch (err) {
    return {
      success: false,
      error: err instanceof RenderPipelineError ? err.message : 'Invalid image.',
      code: 'VALIDATION_ERROR',
    };
  }

  // styleReference is optional — absence is not an error.
  let styleReference: File | null = null;
  const styleReferenceRaw = formData.get('styleReference');
  if (styleReferenceRaw instanceof File && styleReferenceRaw.size > 0) {
    try {
      styleReference = validateRenderImage(styleReferenceRaw);
    } catch (err) {
      return {
        success: false,
        error: err instanceof RenderPipelineError
          ? `Style reference: ${err.message}`
          : 'Invalid style reference image.',
        code: 'VALIDATION_ERROR',
      };
    }
  }

  try {
    const result = await runRenderPipeline(userId, {
      prompt,
      style,
      roomType,
      hd,
      creativity,
      aspectRatio,
      image,
      styleReference,
    });

    // Refresh server-rendered data (My Projects grid, credit-aware pages)
    revalidatePath('/', 'layout');

    return { success: true, result };
  } catch (err) {
    if (err instanceof RenderPipelineError) {
      return {
        success: false,
        error: err.message,
        code: err.code === 'INSUFFICIENT_CREDITS' ? 'INSUFFICIENT_CREDITS' : err.code,
      };
    }
    if (err instanceof ReplicateConfigError) {
      return {
        success: false,
        error: 'Render service is temporarily unavailable. Please try again later.',
        code: 'CONFIG_ERROR',
      };
    }
    if (err instanceof ReplicateRunError) {
      return {
        success: false,
        error: 'The render service failed. Your credits were refunded — please try again.',
        code: 'REPLICATE_ERROR',
      };
    }
    console.error('[render-pipeline] failed', {
      error: err instanceof Error ? err.message : err,
    });
    return {
      success: false,
      error: toPublicErrorMessage(err, 'Render failed. Your credits were refunded.'),
      code: 'INTERNAL_ERROR',
    };
  }
}

export type ProjectsPageResult =
  | { entries: RenderHistoryEntry[]; nextCursor: string | null; error?: undefined }
  | { entries?: undefined; nextCursor?: undefined; error: string };

/** Cursor-paged history for the "My Projects" dashboard (load more). */
export async function loadMoreProjects(cursor: string): Promise<ProjectsPageResult> {
  try {
    const userId = await requireUserId();
    const page = await listRenderHistory(userId, { cursor, limit: 24 });
    return { entries: page.entries, nextCursor: page.nextCursor };
  } catch {
    return { error: 'Could not load more projects.' };
  }
}

export async function deleteProject(
  entryId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const userId = await requireUserId();
    const deleted = await deleteRenderHistoryEntry(userId, entryId.trim());
    return deleted
      ? { success: true }
      : { success: false, error: 'Project not found.' };
  } catch {
    return { success: false, error: 'Could not delete project.' };
  }
}
