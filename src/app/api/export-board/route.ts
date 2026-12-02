import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/session';
import { composePresentationBoard } from '@/lib/export/presentation-board';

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

  // Validate that the URL looks like a real URL (prevents SSRF to localhost).
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(renderUrl);
  } catch {
    return NextResponse.json({ error: 'Invalid renderUrl' }, { status: 400 });
  }
  if (parsedUrl.protocol !== 'https:') {
    return NextResponse.json({ error: 'Only HTTPS render URLs are allowed' }, { status: 400 });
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
    const imageRes = await fetch(renderUrl, {
      headers: { Accept: 'image/*' },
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

    const arrayBuffer = await imageRes.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Source image exceeds 20 MB' }, { status: 413 });
    }

    imageBuffer = Buffer.from(arrayBuffer);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch image';
    return NextResponse.json({ error: message }, { status: 502 });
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
