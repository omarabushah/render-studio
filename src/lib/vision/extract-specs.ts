import 'server-only';

import { getReplicateClient } from '@/lib/replicate/client';

export interface ExtractedSpecs {
  /** Parsed list of individual spec items */
  items: string[];
  /** Raw text returned by the vision model */
  raw: string;
  /** Model slug that produced this result */
  model: string;
}

/**
 * Default vision model for spec extraction.
 * Override with VISION_MODEL env var (must be a Replicate model slug).
 * LLaVA-13B is a reliable open-weight vision-language model for reading text
 * and measurements from architectural drawings.
 */
const DEFAULT_VISION_MODEL = 'yorickvp/llava-13b';

const EXTRACTION_PROMPT = `Look carefully at this image. It may be an architectural floor plan, hand sketch, CAD drawing, or reference photo.

Your task: list everything you can READ or OBSERVE in the image:
- Room names and labels (e.g. "Master Bedroom", "Kitchen")
- Dimensions and measurements (e.g. "3.5m × 4.2m", "12'6\"", "2.4m ceiling")
- Area values (e.g. "15 sqm", "160 sq ft")
- Material or finish callouts (e.g. "Oak flooring", "Marble worktop")
- Scale indicators, north arrows, or grid references
- Any other visible text or numbers

Format your answer as a list. Write each item on its own line beginning with "- ".
Example:
- Master bedroom
- 4.2m × 3.8m
- Ensuite bathroom
- Oak flooring

If no text or measurements are visible in the image, write exactly: NONE`;

function parseRawOutput(raw: string): string[] {
  const lines = raw.split('\n').map((l) => l.trim());

  // Prefer lines that start with common list markers
  const listed = lines
    .filter((l) => /^[-•*]\s/.test(l))
    .map((l) => l.replace(/^[-•*]\s+/, '').trim())
    .filter((l) => l.length > 1 && l.length < 250);

  if (listed.length > 0) return listed;

  // Fallback: lines that look like room labels or contain a number+unit
  const hasContent = lines
    .filter((l) => l.length > 2 && l.length < 250)
    .filter((l) =>
      // contains digit-unit pattern, or 2+ consecutive uppercase letters (label)
      /\d\s*[xX×]\s*\d|\d+\s*(m|ft|cm|sqm|sq|')/.test(l) ||
      /[A-Z]{2}/.test(l),
    )
    .slice(0, 15);

  return hasContent;
}

export async function extractImageSpecs(image: File): Promise<ExtractedSpecs> {
  const replicate = getReplicateClient();
  const model = (
    process.env.VISION_MODEL?.trim() ?? DEFAULT_VISION_MODEL
  ) as `${string}/${string}`;

  const output = await replicate.run(model, {
    input: {
      image,
      prompt: EXTRACTION_PROMPT,
      max_tokens: 600,
      temperature: 0.1,
    },
  });

  // LLaVA (and similar streaming text models) returns string[]
  let raw: string;
  if (Array.isArray(output)) {
    raw = (output as string[]).join('');
  } else if (typeof output === 'string') {
    raw = output;
  } else {
    raw = '';
  }

  const trimmed = raw.trim();

  if (!trimmed || /^none\.?$/i.test(trimmed)) {
    return { items: [], raw: trimmed, model };
  }

  return { items: parseRawOutput(trimmed), raw: trimmed, model };
}
