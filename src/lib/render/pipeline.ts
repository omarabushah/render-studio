import 'server-only';

import { CREDIT_COSTS, type CreditAction, type RenderRequest, type RenderResult } from '@/types';
import {
  consumeCreditsServer,
  refundCreditsServer,
} from '@/lib/billing/consume-credits';
import {
  getReplicateClient,
  getModelSlug,
  REPLICATE_WAIT_SECONDS,
  ReplicateRunError,
} from '@/lib/replicate/client';
import {
  extractImageUrl,
  pollPredictionUntilComplete,
} from '@/lib/replicate/run-prediction';
import { saveRenderHistory } from '@/lib/render/history';
import { getDnaPreset, buildDnaContext } from '@/lib/render/dna-preset';

export const MAX_RENDER_IMAGE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_RENDER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/**
 * Output aspect ratios the studio exposes. `match` means "follow the source
 * image" and is the backward-compatible default when the field is absent.
 * Centralize in `@/types` alongside RenderRequest if more surfaces need it.
 */
export const RENDER_ASPECT_RATIOS = ['match', '1:1', '4:3', '16:9', '4:5'] as const;
export type RenderAspectRatio = (typeof RENDER_ASPECT_RATIOS)[number];

export class RenderPipelineError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'VALIDATION_ERROR'
      | 'INSUFFICIENT_CREDITS'
      | 'REPLICATE_ERROR'
      | 'CONFIG_ERROR',
    readonly status: number,
  ) {
    super(message);
    this.name = 'RenderPipelineError';
  }
}

export interface RenderPipelineInput {
  prompt: string;
  style: RenderRequest['style'];
  roomType: RenderRequest['roomType'];
  hd: boolean;
  /** 0–100 — how far the model may deviate from the source image */
  creativity: number;
  /** Requested output ratio; `match` follows the source image. */
  aspectRatio: RenderAspectRatio;
  image: File;
  /**
   * Optional style-reference image uploaded by the user.
   *
   * flux-kontext-pro only accepts a single `input_image` parameter, so the
   * reference cannot be passed as a second image — doing so would trigger a
   * 422 from Replicate. Instead, its intent is incorporated as a prompt
   * directive. Future dual-image models (e.g. SDXL + IP-Adapter) will use
   * `styleReferenceToModelParams()` to inject it as a real parameter.
   */
  styleReference: File | null;
}

function creativityDirective(creativity: number): string {
  if (creativity <= 25) {
    return 'Stay very close to the source image composition and geometry; refine materials and lighting only.';
  }
  if (creativity <= 60) {
    return 'Keep the overall layout of the source image while reinterpreting finishes, furniture, and lighting.';
  }
  return 'Use the source image as loose inspiration; boldly reimagine the space while keeping its architectural function.';
}

/**
 * Numeric model knobs derived from the creativity slider.
 *
 *   0–25  → strength 0.30 (high adherence to the source image)
 *   26–60 → strength 0.55 (balanced)
 *   61–100→ strength 0.80 (architectural reimagining)
 */
export function creativityToStrength(creativity: number): number {
  if (creativity <= 25) return 0.3;
  if (creativity <= 60) return 0.55;
  return 0.8;
}

/** Models whose input schema accepts an img2img strength parameter. */
function modelSupportsStrength(model: string): boolean {
  const slug = model.toLowerCase();
  // flux-kontext rejects unknown inputs with 422 — creativity is carried via prompt there.
  if (slug.includes('flux-kontext')) return false;
  return (
    slug.includes('sdxl') ||
    slug.includes('stable-diffusion') ||
    slug.includes('img2img') ||
    slug.includes('realistic-vision')
  );
}

/**
 * Extra Replicate inputs for the chosen creativity level. `prompt_strength`
 * is the canonical img2img knob on Replicate (1 - denoising adherence).
 */
export function creativityToModelParams(
  creativity: number,
  model: string,
): Record<string, number> {
  if (!modelSupportsStrength(model)) {
    return {};
  }
  return { prompt_strength: creativityToStrength(creativity) };
}

/**
 * SDXL-family models size output via explicit width/height rather than a
 * ratio enum. Values are the nearest SDXL-native (~1MP, multiple-of-64)
 * buckets for each requested ratio.
 */
const SD_DIMENSIONS: Record<Exclude<RenderAspectRatio, 'match'>, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '4:3': { width: 1152, height: 896 },
  '16:9': { width: 1344, height: 768 },
  '4:5': { width: 896, height: 1120 },
};

/**
 * Extra Replicate inputs for the requested output aspect ratio, gated per
 * model family (same pattern as creativityToModelParams):
 *
 *   - flux-kontext models accept an `aspect_ratio` enum (e.g. "16:9");
 *     their default is "match_input_image", so for `match` we send nothing.
 *   - SDXL / Stable Diffusion-family models accept `width`/`height`.
 *   - Unknown model slugs get NO ratio params. The current model returned by
 *     getModelSlug() is deployment configuration, and some models (notably
 *     flux-kontext) reject unrecognized inputs with a 422 — so when we can't
 *     positively identify the schema, we omit the knob entirely and the
 *     output simply follows the source image's ratio. This keeps the
 *     generation flow stable on every configuration.
 */
export function aspectRatioToModelParams(
  aspectRatio: RenderAspectRatio,
  model: string,
): Record<string, number | string> {
  if (aspectRatio === 'match') return {};

  const slug = model.toLowerCase();
  if (slug.includes('flux-kontext')) {
    return { aspect_ratio: aspectRatio };
  }
  if (
    slug.includes('sdxl') ||
    slug.includes('stable-diffusion') ||
    slug.includes('img2img') ||
    slug.includes('realistic-vision')
  ) {
    return SD_DIMENSIONS[aspectRatio];
  }
  return {};
}

/**
 * For models that accept a second image for style transfer (e.g. SDXL +
 * IP-Adapter). flux-kontext-pro has a single `input_image` slot, so this
 * always returns `{}` for that family — the intent is carried via prompt.
 */
function styleReferenceToModelParams(
  styleReference: File | null,
  model: string,
): Record<string, File> {
  if (!styleReference) return {};
  const slug = model.toLowerCase();
  // Guard: flux-kontext rejects unknown inputs with 422.
  if (slug.includes('flux-kontext')) return {};
  // Future: SDXL-family IP-Adapter.
  if (
    slug.includes('sdxl') ||
    slug.includes('stable-diffusion') ||
    slug.includes('img2img')
  ) {
    return { style_image: styleReference };
  }
  return {};
}

/**
 * Assembles the final Replicate prompt.
 *
 * Structure when DNA is active:
 *   [Mandatory Context — Project DNA] Materials: X · Lighting: Y · Camera: Z
 *   --- [user prompt]. Architectural [room] space. Visual style: [style]. ...
 *
 * The `---` separator lets server logs (and the model's attention) clearly
 * distinguish persistent DNA standards from render-specific details.
 */
function buildPrompt(input: RenderPipelineInput, dnaContext: string | null): string {
  const styleDirective = input.styleReference
    ? 'Apply the visual style, material palette, color temperature, and finish quality from the provided style reference image.'
    : null;

  // DNA block is prepended with a hard separator so the model treats it as
  // higher-priority context that frames everything that follows.
  const dnaBlock = dnaContext ? `${dnaContext} ---` : null;

  return [
    dnaBlock,
    input.prompt,
    `Architectural ${input.roomType} space.`,
    `Visual style: ${input.style}.`,
    styleDirective,
    creativityDirective(input.creativity),
    input.hd
      ? 'Photorealistic HD architectural render, professional lighting, high detail.'
      : 'Architectural visualization, clean composition.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function validateRenderImage(image: unknown): File {
  if (!(image instanceof File) || image.size === 0) {
    throw new RenderPipelineError('A source image is required.', 'VALIDATION_ERROR', 400);
  }
  if (!ACCEPTED_RENDER_IMAGE_TYPES.has(image.type)) {
    throw new RenderPipelineError('Image must be JPEG, PNG, or WebP.', 'VALIDATION_ERROR', 400);
  }
  if (image.size > MAX_RENDER_IMAGE_BYTES) {
    throw new RenderPipelineError('Image must be 10MB or smaller.', 'VALIDATION_ERROR', 400);
  }
  return image;
}

/**
 * Three-phase render pipeline:
 *
 *   Phase 1 — CREDIT DEDUCTION (one conditional UPDATE)
 *     A single atomic statement checks the balance and debits the cost. No AI network call is made while the lock is held.
 *     If credits are insufficient the pipeline aborts here — no Replicate call
 *     is made and no credits are consumed.
 *
 *   Phase 2 — AI GENERATION (Replicate API call, seconds to minutes, NO lock)
 *     The database connection is fully released before this phase begins.
 *     This is where the render actually happens.
 *
 *   Phase 3 — PERSIST RESULT / REFUND
 *     On success: save a succeeded RenderHistory row.
 *     On failure: atomically refund the debited credits, then save a failed row.
 *     The refund is a single atomic UPDATE (GREATEST(0, consumed - cost)).
 */
export async function runRenderPipeline(
  userId: string,
  input: RenderPipelineInput,
): Promise<RenderResult & { historyId: string; remainingBalance: number }> {
  const creditAction: CreditAction = input.hd ? 'render_hd' : 'render_standard';
  const creditsCost = CREDIT_COSTS[creditAction];

  // ── Phase 1: Check-and-Deduct (transaction commits before any AI call) ────
  const debit = await consumeCreditsServer(userId, creditAction, {
    source: 'render_pipeline',
  });
  if (!debit.success) {
    throw new RenderPipelineError(
      'Insufficient credits for this render.',
      'INSUFFICIENT_CREDITS',
      402,
    );
  }

  // ── Phase 2: AI Generation (database lock fully released at this point) ───
  try {
    const replicate = getReplicateClient();
    const model = getModelSlug();
    const creativityParams = creativityToModelParams(input.creativity, model);
    const aspectRatioParams = aspectRatioToModelParams(input.aspectRatio, model);
    const styleRefParams = styleReferenceToModelParams(input.styleReference, model);

    // Failure to read DNA is non-fatal — render continues without injection.
    const dnaPreset = await getDnaPreset(userId).catch((err) => {
      console.warn('[render-pipeline] DNA fetch failed — continuing without DNA', err);
      return null;
    });
    const dnaContext = buildDnaContext(dnaPreset);
    const usingDnaPreset = dnaContext !== null;
    const finalPrompt = buildPrompt(input, dnaContext);

    console.log('[render-pipeline] generation start', {
      model,
      creativity: input.creativity,
      aspectRatio: input.aspectRatio,
      hasStyleReference: input.styleReference !== null,
      styleRefPassedAsParam: Object.keys(styleRefParams).length > 0,
      usingDnaPreset,
      ...creativityParams,
      ...aspectRatioParams,
    });

    // Verification log — shows the exact string sent to Replicate.
    console.log('[render-pipeline] final prompt →\n', finalPrompt);

    let prediction = await replicate.predictions.create({
      model,
      input: {
        prompt: finalPrompt,
        input_image: input.image,
        ...creativityParams,
        ...aspectRatioParams,
        ...styleRefParams,
      },
      wait: REPLICATE_WAIT_SECONDS,
    });

    if (prediction.status !== 'succeeded') {
      prediction = await pollPredictionUntilComplete(prediction.id);
    }

    const imageUrl = extractImageUrl(prediction.output);
    if (!imageUrl) {
      throw new ReplicateRunError(
        'Replicate returned an unexpected output format.',
        prediction.id,
      );
    }

    // ── Phase 3a: Persist success ──────────────────────────────────────────
    const historyId = await saveRenderHistory({
      userId,
      action: creditAction,
      prompt: input.prompt,
      style: input.style,
      roomType: input.roomType,
      creativity: input.creativity,
      aspectRatio: input.aspectRatio,
      hd: input.hd,
      predictionId: prediction.id,
      imageUrl,
      creditsCost,
      status: 'succeeded',
    });

    return {
      id: prediction.id,
      imageUrl,
      prompt: input.prompt,
      createdAt: Date.now(),
      creditsCost,
      historyId,
      remainingBalance: debit.remainingBalance,
    };
  } catch (err) {
    // ── Phase 3b: Refund + persist failure ────────────────────────────────
    // refundCreditsServer is a single atomic UPDATE — no transaction needed.
    await refundCreditsServer(userId, creditAction, {
      source: 'render_pipeline',
      reason: 'generation_failed',
      predictionId: err instanceof ReplicateRunError ? (err.predictionId ?? null) : null,
    }).catch((refundErr) => {
      console.error('[render-pipeline] refund failed — credits NOT returned', {
        userId,
        creditAction,
        error: refundErr instanceof Error ? refundErr.message : refundErr,
      });
    });

    await saveRenderHistory({
      userId,
      action: creditAction,
      prompt: input.prompt,
      style: input.style,
      roomType: input.roomType,
      creativity: input.creativity,
      aspectRatio: input.aspectRatio,
      hd: input.hd,
      predictionId: err instanceof ReplicateRunError ? (err.predictionId ?? null) : null,
      imageUrl: null,
      creditsCost: 0,
      status: 'failed',
    }).catch(() => {});

    throw err;
  }
}
