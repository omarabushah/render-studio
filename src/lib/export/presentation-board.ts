import 'server-only';
import sharp from 'sharp';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface PresentationBoardParams {
  /** Raw PNG/JPEG/WebP buffer fetched from the render URL. */
  imageBuffer: Buffer;
  projectTitle: string;
  architectName: string;
  /** e.g. "16:9", "4:3", "1:1", "match" */
  aspectRatio: string;
  /** DNA material palette — empty string if not set. */
  materialPalette: string;
  /** Pre-formatted timestamp string, e.g. "15 Jun 2026" */
  timestamp: string;
}

// ─── Colour tokens ────────────────────────────────────────────────────────────
// These are static strings, not Tailwind classes — they are embedded in SVG.
const BORDER_BG = '#f4f4f5';   // zinc-100   — the matting frame
const PLATE_BG  = '#09090b';   // zinc-950   — title plate background
const PLATE_DIV = '#27272a';   // zinc-800   — 1 px top border on plate
const TEXT_PRI  = '#fafafa';   // zinc-50    — project title
const TEXT_SEC  = '#a1a1aa';   // zinc-400   — architect name / labels
const TEXT_DIM  = '#52525b';   // zinc-600   — secondary right-side text

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Escape characters that are unsafe inside SVG text content. */
function xmlEsc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Clamp a value between min and max. */
function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// ─── SVG title-plate builder ─────────────────────────────────────────────────

/**
 * Returns an SVG Buffer for the title plate.
 *
 * Layout:
 *   LEFT  col : Project Title (line 1)  ·  Architect Name (line 2)
 *   RIGHT col : Aspect ratio (line 1)   ·  Material · Timestamp (line 2)
 */
function buildTitlePlateSvg(
  plateW: number,
  plateH: number,
  params: Omit<PresentationBoardParams, 'imageBuffer'>,
): Buffer {
  const { projectTitle, architectName, aspectRatio, materialPalette, timestamp } = params;

  const pad = Math.round(plateW * 0.025);         // horizontal padding ~2.5%
  const titleSize  = clamp(Math.round(plateH * 0.30), 14, 36);
  const metaSize   = clamp(Math.round(plateH * 0.21), 10, 24);
  const line1Y     = Math.round(plateH * 0.43);   // baseline of first line
  const line2Y     = Math.round(plateH * 0.79);   // baseline of second line

  // Right-side meta: always show ratio; append material if non-empty
  const rightLine1 = xmlEsc(aspectRatio === 'match' ? 'Auto Ratio' : aspectRatio.toUpperCase());
  const rightLine2Parts = [
    materialPalette ? xmlEsc(materialPalette) : null,
    xmlEsc(timestamp),
  ].filter(Boolean);
  const rightLine2 = rightLine2Parts.join('  ·  ');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${plateW}" height="${plateH}"
     viewBox="0 0 ${plateW} ${plateH}">

  <!-- Background -->
  <rect width="${plateW}" height="${plateH}" fill="${PLATE_BG}"/>

  <!-- Top divider line -->
  <rect x="0" y="0" width="${plateW}" height="1" fill="${PLATE_DIV}"/>

  <!-- LEFT: Project Title -->
  <text
    x="${pad}" y="${line1Y}"
    font-family="'Courier New', 'DejaVu Sans Mono', monospace"
    font-size="${titleSize}"
    font-weight="700"
    fill="${TEXT_PRI}"
    text-anchor="start"
    dominant-baseline="auto"
  >${xmlEsc(projectTitle || 'Untitled Project')}</text>

  <!-- LEFT: Architect Name -->
  <text
    x="${pad}" y="${line2Y}"
    font-family="'Courier New', 'DejaVu Sans Mono', monospace"
    font-size="${metaSize}"
    font-weight="400"
    fill="${TEXT_SEC}"
    text-anchor="start"
    dominant-baseline="auto"
  >${xmlEsc(architectName || 'Anonymous')}</text>

  <!-- RIGHT: Aspect Ratio -->
  <text
    x="${plateW - pad}" y="${line1Y}"
    font-family="'Courier New', 'DejaVu Sans Mono', monospace"
    font-size="${metaSize}"
    font-weight="400"
    fill="${TEXT_SEC}"
    text-anchor="end"
    dominant-baseline="auto"
  >${rightLine1}</text>

  <!-- RIGHT: Material · Timestamp -->
  <text
    x="${plateW - pad}" y="${line2Y}"
    font-family="'Courier New', 'DejaVu Sans Mono', monospace"
    font-size="${Math.round(metaSize * 0.88)}"
    font-weight="400"
    fill="${TEXT_DIM}"
    text-anchor="end"
    dominant-baseline="auto"
  >${rightLine2}</text>

</svg>`;

  return Buffer.from(svg);
}

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Composes a jury-ready presentation board PNG entirely in memory.
 *
 * Layout:
 *   ┌────────────────────────────────────────────┐
 *   │          zinc-100 matting border (5%)       │
 *   │  ┌──────────────────────────────────────┐  │
 *   │  │         RENDER IMAGE                  │  │
 *   │  └──────────────────────────────────────┘  │
 *   │          zinc-100 matting border (5%)       │
 *   ├────────────────────────────────────────────┤
 *   │ Project Title            16:9 · Materials  │  ← zinc-950 title plate
 *   │ Architect Name                Jun 15 2026  │
 *   └────────────────────────────────────────────┘
 *
 * The original render is never mutated — this is purely a virtual composite.
 */
export async function composePresentationBoard(
  params: PresentationBoardParams,
): Promise<Buffer> {
  const { imageBuffer, ...meta } = params;

  // ── Load and introspect the source image ──────────────────────────────
  const src = sharp(imageBuffer);
  const { width: imgW = 1024, height: imgH = 1024 } = await src.metadata();

  // Ensure a valid source buffer (decoded) for compositing
  const srcBuffer = await src.ensureAlpha().toBuffer();

  // ── Compute layout dimensions ─────────────────────────────────────────
  const maxDim    = Math.max(imgW, imgH);
  const border    = Math.floor(maxDim * 0.05);           // 5% white matting
  const plateH    = clamp(Math.floor(maxDim * 0.09), 80, 140); // 9%, 80–140 px

  const canvasW   = imgW + 2 * border;
  const canvasH   = imgH + 2 * border + plateH;

  // ── Build the title-plate SVG ─────────────────────────────────────────
  const plateSvg = buildTitlePlateSvg(canvasW, plateH, meta);

  // ── Compose the final board ───────────────────────────────────────────
  //
  // 1. Zinc-100 base canvas (full board dimensions)
  // 2. Render image offset by (border, border)
  // 3. Title plate SVG anchored to the bottom strip
  //
  const board = await sharp({
    create: {
      width: canvasW,
      height: canvasH,
      channels: 3,
      background: BORDER_BG,
    },
  })
    .composite([
      {
        input: srcBuffer,
        top: border,
        left: border,
      },
      {
        input: plateSvg,
        top: imgH + 2 * border,
        left: 0,
      },
    ])
    .png({ compressionLevel: 8 })
    .toBuffer();

  return board;
}
