/**
 * Server-only Replicate helpers. Never import from client components.
 */
import type { Prediction } from 'replicate';
import {
  getReplicateClient,
  getModelSlug,
  REPLICATE_WAIT_SECONDS,
  ReplicateRunError,
} from './client';

export { ReplicateConfigError, ReplicateRunError } from './client';
export { REPLICATE_WAIT_SECONDS } from './client';

export interface ReplicateRunInput {
  prompt: string;
  /** File or URL — SDK uploads files automatically */
  input_image: File | string;
}

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 60;

export function extractImageUrl(output: unknown): string | null {
  if (typeof output === 'string' && output.startsWith('http')) return output;
  if (Array.isArray(output)) {
    const first = output.find((item) => typeof item === 'string' && item.startsWith('http'));
    if (typeof first === 'string') return first;
  }
  return null;
}

export async function pollPredictionUntilComplete(
  predictionId: string,
): Promise<Prediction> {
  const replicate = getReplicateClient();

  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    const prediction = await replicate.predictions.get(predictionId);

    if (prediction.status === 'succeeded') return prediction;
    if (prediction.status === 'failed' || prediction.status === 'canceled') {
      throw new ReplicateRunError(
        typeof prediction.error === 'string'
          ? prediction.error
          : `Prediction ${prediction.status}`,
        predictionId,
      );
    }

    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  throw new ReplicateRunError('Render timed out waiting for Replicate.', predictionId);
}

function formatReplicateError(err: unknown): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const apiErr = err as { message?: string; response?: Response };
    if (apiErr.response) {
      return `Replicate request failed (${apiErr.response.status})`;
    }
  }
  if (err instanceof Error) return err.message;
  return 'Unknown Replicate error';
}

/**
 * Creates a prediction via replicate.predictions.create (Prefer: wait=60).
 */
export async function runReplicatePrediction(
  input: ReplicateRunInput,
): Promise<{ predictionId: string; imageUrl: string }> {
  const replicate = getReplicateClient();
  const model = getModelSlug();

  let prediction: Prediction;

  try {
    prediction = await replicate.predictions.create({
      model,
      input: {
        prompt: input.prompt,
        input_image: input.input_image,
      },
      wait: REPLICATE_WAIT_SECONDS,
    });
  } catch (err) {
    throw new ReplicateRunError(formatReplicateError(err));
  }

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

  return { predictionId: prediction.id, imageUrl };
}
