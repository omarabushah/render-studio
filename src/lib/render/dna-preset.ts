import 'server-only';
import { prisma } from '@/lib/prisma';

export interface DnaPresetData {
  defaultMaterialPalette: string | null;
  defaultLightingStyle: string | null;
  defaultCameraAngle: string | null;
}

export interface DnaPreset extends DnaPresetData {
  id: string;
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function getDnaPreset(userId: string): Promise<DnaPreset | null> {
  return prisma.userDnaPreset.findUnique({ where: { userId } });
}

export async function upsertDnaPreset(
  userId: string,
  data: DnaPresetData,
): Promise<DnaPreset> {
  return prisma.userDnaPreset.upsert({
    where: { userId },
    create: { userId, ...data },
    update: { ...data },
  });
}

export async function clearDnaField(
  userId: string,
  field: keyof DnaPresetData,
): Promise<void> {
  await prisma.userDnaPreset.upsert({
    where: { userId },
    create: { userId, [field]: null },
    update: { [field]: null },
  });
}

/** Build the Mandatory Context block injected into every render prompt. */
export function buildDnaContext(preset: DnaPresetData | null): string | null {
  if (!preset) return null;

  const lines: string[] = [];
  if (preset.defaultMaterialPalette) {
    lines.push(`Materials: ${preset.defaultMaterialPalette}`);
  }
  if (preset.defaultLightingStyle) {
    lines.push(`Lighting: ${preset.defaultLightingStyle}`);
  }
  if (preset.defaultCameraAngle) {
    lines.push(`Camera: ${preset.defaultCameraAngle}`);
  }

  if (lines.length === 0) return null;

  return `[Mandatory Context — Project DNA] ${lines.join(' · ')}`;
}
