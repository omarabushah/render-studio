import Replicate from 'replicate';

export const REPLICATE_WAIT_SECONDS = 60;

export class ReplicateConfigError extends Error {
  readonly code = 'CONFIG_ERROR' as const;
}

export class ReplicateRunError extends Error {
  readonly code = 'REPLICATE_ERROR' as const;
  constructor(
    message: string,
    public readonly predictionId?: string,
  ) {
    super(message);
  }
}

export function getReplicateClient(): Replicate {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  if (!token) {
    throw new ReplicateConfigError('REPLICATE_API_TOKEN is not configured on the server.');
  }
  return new Replicate({ auth: token });
}

export function getModelSlug(): string {
  return process.env.REPLICATE_MODEL?.trim() || 'black-forest-labs/flux-kontext-pro';
}
