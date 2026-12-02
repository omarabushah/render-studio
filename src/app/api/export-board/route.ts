import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/session';
import { composePresentationBoard } from '@/lib/export/presentation-board';
import { enforceApiRateLimit } from '@/lib/security/api-rate-limit';

export const runtime = 'nodejs';

// ─── Request schema ───────────────────────────────────────────────────────────

interface ExportBoardBody {
  renderUrl: string;
  projectTitle: string;
  architectName: string;
  aspectRatio: string;
  materialPalette: string;
  timestamp: string;
}

const MAX_BODY_BYTES = 512;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB

/**
 * Hosts the server may fetch render images from. Renders are produced by
 * Replicate and served from its delivery CDN; anything else is rejected so
 * the route can't be used to reach internal or arbitrary hosts (SSRF).
 * An entry matches the host itself and any of its subdomains.
 */
const ALLOWED_RENDER_HOSTS = ['replicate.delivery'] as const;

function isAllowedRenderUrl(url: URL): boolean {
  if (url.protocol !== 'https:') return false;
  // No embedded credentials, no non-default ports.
  if (url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return ALLOWED_RENDER_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  // ── Auth ──────────────────────────────────────────────────────────────
  const userId = await getUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rateLimited = await enforceApiRateLimit('exportBoard', userId);
  if (rateLimited) {
    return rateLimited;
  }

  // ── Parse body ────────────────────────────────────────────────────────
  let body: ExportBoardBody;
  try {
    body = (await request.json()) as ExportBoardBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { renderUrl, projectTitle, architectName, aspectRatio, materialPalette, timestamp } = body;

  if (!renderUrl || typeof renderUrl !== 'string') {
    return NextResponse.json({ error: 'renderUrl is required' }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(renderUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid renderUrl' }, { status: 400 });
  }
  if (!isAllowedRenderUrl(parsedUrl)) {
    return NextResponse.json(
      { error: 'renderUrl must be an HTTPS render from an allowed host' },
      { status: 400 },
    );
  }

  // Sanitise text fields — truncate to reasonable lengths
  const safeTitle     = String(projectTitle   ?? '').slice(0, MAX_BODY_BYTES);
  const safeArchitect = String(architectName  ?? '').slice(0, MAX_BODY_BYTES);
  const safeRatio     = String(aspectRatio    ?? 'match').slice(0, 16);
  const safeMaterial  = String(materialPalette ?? '').slice(0, MAX_BODY_BYTES);
  const safeTimestamp = String(timestamp       ?? '').slice(0, 32);

  // ── Fetch the render image ────────────────────────────────────────────
  let imageBuffer: Buffer;
  try {
    const imageRes = await fetch(parsedUrl, {
      headers: { Accept: 'image/*' },
      // A redirect could point anywhere — refuse rather than follow it.
      redirect: 'error',
      // 20 s timeout guard
      signal: AbortSignal.timeout(20_000),
    });

    if (!imageRes.ok) {
      return NextResponse.json(
        { error: `Could not fetch render image (${imageRes.status})` },
        { status: 502 },
      );
    }

    const contentType = imageRes.headers.get('content-type') ?? '';
    const baseType = contentType.split(';')[0].trim();
    if (!ALLOWED_IMAGE_TYPES.has(baseType)) {
      return NextResponse.json(
        { error: 'Render URL does not point to a supported image type' },
        { status: 400 },
      );
    }

    // Reject oversized images before buffering them when the size is declared.
    const declaredLength = Number(imageRes.headers.get('content-length') ?? 0);
    if (declaredLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Source image exceeds 20 MB' }, { status: 413 });
    }

    const arrayBuffer = await imageRes.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Source image exceeds 20 MB' }, { status: 413 });
    }

    imageBuffer = Buffer.from(arrayBuffer);
  } catch (err) {
    console.error('[export-board] image fetch failed', err);
    return NextResponse.json({ error: 'Could not fetch render image' }, { status: 502 });
  }

  // ── Compose the presentation board ───────────────────────────────────
  let boardBuffer: Buffer;
  try {
    boardBuffer = await composePresentationBoard({
      imageBuffer,
      projectTitle: safeTitle,
      architectName: safeArchitect,
      aspectRatio: safeRatio,
      materialPalette: safeMaterial,
      timestamp: safeTimestamp,
    });
  } catch (err) {
    console.error('[export-board] composition error', err);
    return NextResponse.json({ error: 'Image composition failed' }, { status: 500 });
  }

  // ── Return the PNG ────────────────────────────────────────────────────
  const slug = safeTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'board';

  return new NextResponse(new Uint8Array(boardBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': `attachment; filename="presentation-${slug}-${Date.now()}.png"`,
      'Cache-Control': 'no-store',
    },
  });
}
