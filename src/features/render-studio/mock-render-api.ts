import type { RenderRequest, RenderResult } from '@/types';

export type RenderApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'CONFIG_ERROR'
  | 'REPLICATE_ERROR'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'INSUFFICIENT_CREDITS'
  | 'UNAUTHORIZED'
  | 'UNKNOWN';

/** Thrown when the internal /api/render route fails */
export class RenderApiError extends Error {
  readonly code: RenderApiErrorCode;
  readonly status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'RenderApiError';
    this.status = status;
    this.code = (code as RenderApiErrorCode) ?? 'UNKNOWN';
  }
}

interface ApiErrorBody {
  error?: string;
  code?: string;
}

/**
 * Absolute URL for the render API (avoids locale-relative resolution issues).
 * Browser: http://localhost:3000/api/render
 */
export function getRenderApiUrl(): string {
  if (typeof window !== 'undefined') {
    return new URL('/api/render', window.location.origin).href;
  }

  const base =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

  return new URL('/api/render', base).href;
}

/**
 * Calls the server-side Replicate proxy at /api/render.
 * The API token never leaves the server — only FormData is sent from the browser.
 */
export async function generateRender(
  request: RenderRequest,
  imageFile: File,
): Promise<RenderResult> {
  const formData = new FormData();
  formData.append('image', imageFile);
  formData.append('prompt', request.prompt);
  formData.append('style', request.style);
  formData.append('roomType', request.roomType);
  formData.append('hd', String(request.hd));

  const url = getRenderApiUrl();
  let response: Response;

  try {
    response = await fetch(url, {
      method: 'POST',
      body: formData,
      credentials: 'same-origin',
      cache: 'no-store',
    });
  } catch (cause) {
    const detail =
      cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : 'Unknown error';

    if (process.env.NODE_ENV === 'development') {
      console.error('[generateRender] fetch failed:', url, detail);
    }

    throw new RenderApiError(
      `Could not reach the render service at ${url}. Check your connection and try again.`,
      0,
      'NETWORK_ERROR',
    );
  }

  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      /* non-JSON error body */
    }

    const message =
      body.error ??
      (response.status === 503
        ? 'Render service is not configured yet.'
        : 'Render failed. Please try again.');

    throw new RenderApiError(message, response.status, body.code);
  }

  return response.json() as Promise<RenderResult>;
}

/** @deprecated Use generateRender — kept for barrel compatibility */
export const mockGenerateRender = generateRender;
