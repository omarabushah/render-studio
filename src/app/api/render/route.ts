import { NextResponse } from 'next/server';
import { requireUserId } from '@/lib/auth/session';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';
import { toPublicErrorMessage } from '@/lib/security/public-error';
import type { RenderRequest } from '@/types';
import {
  ReplicateConfigError,
  ReplicateRunError,
} from '@/lib/replicate/client';
import {
  RenderPipelineError,
  RENDER_ASPECT_RATIOS,
  runRenderPipeline,
  validateRenderImage,
  type RenderAspectRatio,
} from '@/lib/render/pipeline';

export const runtime = 'nodejs';
export const maxDuration = 120;

function jsonError(message: string, status: number, code?: string) {
  return NextResponse.json({ error: message, code }, { status });
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return jsonError('Sign in required', 401, 'UNAUTHORIZED');
  }

  const rateLimited = await enforceApiRateLimit('render', userId);
  if (rateLimited) {
    return rateLimited;
  }

  try {
    const formData = await request.formData();

    const prompt = formData.get('prompt')?.toString().trim();
    const style = formData.get('style')?.toString() as RenderRequest['style'] | undefined;
    const roomType = formData.get('roomType')?.toString() as RenderRequest['roomType'] | undefined;
    const hd = formData.get('hd')?.toString() === 'true';
    const creativityRaw = Number.parseInt(formData.get('creativity')?.toString() ?? '50', 10);
    const creativity = Number.isFinite(creativityRaw)
      ? Math.max(0, Math.min(100, creativityRaw))
      : 50;

    const aspectRatioField = formData.get('aspectRatio')?.toString();
    const aspectRatio: RenderAspectRatio =
      aspectRatioField && RENDER_ASPECT_RATIOS.includes(aspectRatioField as RenderAspectRatio)
        ? (aspectRatioField as RenderAspectRatio)
        : 'match';

    if (!prompt) {
      return jsonError('A prompt is required.', 400, 'VALIDATION_ERROR');
    }
    if (!style || !roomType) {
      return jsonError('Style and room type are required.', 400, 'VALIDATION_ERROR');
    }

    const image = validateRenderImage(formData.get('image'));

    const result = await runRenderPipeline(userId, {
      prompt,
      style,
      roomType,
      hd,
      creativity,
      aspectRatio,
      image,
      styleReference: null,
    });

    console.log('[api/render] Success', {
      predictionId: result.id,
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error('[api/render] Failed', {
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : err,
    });

    if (err instanceof RenderPipelineError) {
      return jsonError(err.message, err.status, err.code);
    }
    if (err instanceof ReplicateConfigError) {
      return jsonError(
        'Render service is temporarily unavailable. Please try again later.',
        503,
        err.code,
      );
    }
    if (err instanceof ReplicateRunError) {
      console.error('[api/render] Replicate error:', err.message, err.predictionId);
      return jsonError(
        err.message.includes('422')
          ? 'Invalid render input for the AI model. Try a smaller image or a shorter prompt.'
          : 'The render service failed. Please try again in a moment.',
        502,
        err.code,
      );
    }

    return jsonError(
      toPublicErrorMessage(err, 'An unexpected error occurred while rendering.'),
      500,
      'INTERNAL_ERROR',
    );
  }
}
