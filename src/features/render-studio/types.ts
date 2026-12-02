import type { RenderRequest, RenderResult } from '@/types';

export type RenderStyle = RenderRequest['style'];
export type RoomType = RenderRequest['roomType'];

export interface UploadedImage {
  file: File;
  previewUrl: string;
}

export interface RenderStudioState {
  prompt: string;
  style: RenderStyle;
  room: RoomType;
  upload: UploadedImage | null;
  isGenerating: boolean;
  error: string | null;
  result: RenderResult | null;
}

export const RENDER_STYLES: RenderStyle[] = [
  'photorealistic',
  'sketch',
  'watercolor',
  'minimalist',
];

export const ROOM_TYPES: RoomType[] = [
  'living',
  'bedroom',
  'kitchen',
  'office',
  'exterior',
];
