'use server';

import { requireUserId } from '@/lib/auth/session';
import {
  getDnaPreset,
  upsertDnaPreset,
  type DnaPreset,
  type DnaPresetData,
} from '@/lib/render/dna-preset';

export type LoadDnaResult =
  | { success: true; preset: DnaPreset | null }
  | { success: false; error: string };

export type SaveDnaResult =
  | { success: true; preset: DnaPreset }
  | { success: false; error: string };

export async function loadDnaPresetAction(): Promise<LoadDnaResult> {
  try {
    const userId = await requireUserId();
    const preset = await getDnaPreset(userId);
    return { success: true, preset };
  } catch {
    return { success: false, error: 'Not authenticated' };
  }
}

export async function saveDnaPresetAction(
  data: DnaPresetData,
): Promise<SaveDnaResult> {
  try {
    const userId = await requireUserId();

    const trimmed: DnaPresetData = {
      defaultMaterialPalette: data.defaultMaterialPalette?.trim() || null,
      defaultLightingStyle: data.defaultLightingStyle?.trim() || null,
      defaultCameraAngle: data.defaultCameraAngle?.trim() || null,
    };

    const preset = await upsertDnaPreset(userId, trimmed);
    return { success: true, preset };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Save failed';
    return { success: false, error: message };
  }
}
