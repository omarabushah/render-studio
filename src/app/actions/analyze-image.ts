'use server';

import { AuthenticationRequiredError, requireUserId } from '@/lib/auth/session';
import { enforceActionRateLimit } from '@/lib/security/action-rate-limit';
import {
  MAX_RENDER_IMAGE_BYTES,
  ACCEPTED_RENDER_IMAGE_TYPES,
} from '@/lib/render/pipeline';
import { extractImageSpecs, type ExtractedSpecs } from '@/lib/vision/extract-specs';

export type AnalyzeImageResult =
  | { success: true; specs: ExtractedSpecs }
  | {
      success: false;
      error: string;
      code: 'UNAUTHORIZED' | 'RATE_LIMITED' | 'VALIDATION_ERROR' | 'VISION_ERROR';
    };

/**
 * Pre-render vision analysis: scan the structural guide for room labels,
 * dimensions, and text annotations. No credits consumed — analysis is a
 * complimentary capability. Rate-limited to 20 calls/hour per user.
 */
export async function analyzeStructuralGuide(
  formData: FormData,
): Promise<AnalyzeImageResult> {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      return { success: false, error: 'Sign in required.', code: 'UNAUTHORIZED' };
    }
    return { success: false, error: 'Sign in required.', code: 'UNAUTHORIZED' };
  }

  const rateLimited = await enforceActionRateLimit('analyze', userId);
  if (rateLimited) {
    return { success: false, error: rateLimited, code: 'RATE_LIMITED' };
  }

  const file = formData.get('image');
  if (!(file instanceof File) || file.size === 0) {
    return {
      success: false,
      error: 'An image is required.',
      code: 'VALIDATION_ERROR',
    };
  }
  if (!ACCEPTED_RENDER_IMAGE_TYPES.has(file.type)) {
    return {
      success: false,
      error: 'Image must be JPEG, PNG, or WebP.',
      code: 'VALIDATION_ERROR',
    };
  }
  if (file.size > MAX_RENDER_IMAGE_BYTES) {
    return {
      success: false,
      error: 'Image must be 10 MB or smaller.',
      code: 'VALIDATION_ERROR',
    };
  }

  try {
    const specs = await extractImageSpecs(file);
    return { success: true, specs };
  } catch (err) {
    console.error(
      '[analyze-image] Vision extraction failed:',
      err instanceof Error ? err.message : err,
    );
    return {
      success: false,
      error:
        'Could not analyse the image. The vision service may be temporarily unavailable.',
      code: 'VISION_ERROR',
    };
  }
}
