'use client';

import { useCallback, useRef, useState } from 'react';
import { Camera, Grid3x3, ImagePlus, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UploadedImage } from '../types';

/** Matches `ACCEPTED_RENDER_IMAGE_TYPES` in pipeline.ts */
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Matches `MAX_RENDER_IMAGE_BYTES` in pipeline.ts (10 MB) */
const MAX_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_SIZE_MB = 10;

export type ReferenceImageMode = 'floorplan' | 'photo';

const MODE_OPTIONS: {
  id: ReferenceImageMode;
  label: string;
  hint: string;
  icon: typeof Grid3x3;
}[] = [
  {
    id: 'floorplan',
    label: 'Floor plan',
    hint: 'Structural guide — plans, sketches, CAD exports',
    icon: Grid3x3,
  },
  {
    id: 'photo',
    label: 'Reference photo',
    hint: 'Existing space or mood reference',
    icon: Camera,
  },
];

interface ImageDropZoneProps {
  value: UploadedImage | null;
  onChange: (upload: UploadedImage | null) => void;
  disabled?: boolean;
}

export function ImageDropZone({ value, onChange, disabled }: ImageDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ReferenceImageMode>('floorplan');
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeMode = MODE_OPTIONS.find((option) => option.id === mode)!;

  const processFile = useCallback(
    (file: File) => {
      setLocalError(null);

      if (!ACCEPTED_TYPES.includes(file.type as (typeof ACCEPTED_TYPES)[number])) {
        setLocalError('Use JPEG, PNG, or WebP.');
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setLocalError(`Max file size is ${MAX_SIZE_MB}MB.`);
        return;
      }

      if (value?.previewUrl) {
        URL.revokeObjectURL(value.previewUrl);
      }

      onChange({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    },
    [onChange, value?.previewUrl],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (disabled) return;
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [disabled, processFile],
  );

  function clearUpload() {
    if (value?.previewUrl) URL.revokeObjectURL(value.previewUrl);
    onChange(null);
    setLocalError(null);
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1.5 rounded-md border border-white/[0.06] bg-[oklch(0.10_0.03_270)] p-1">
        {MODE_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isActive = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              disabled={disabled}
              onClick={() => setMode(option.id)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-sm px-2 py-2 text-[11px] font-medium transition-colors disabled:opacity-50',
                isActive
                  ? 'bg-violet-500/15 text-violet-200'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {option.label}
            </button>
          );
        })}
      </div>

      {value ? (
        <div className="relative overflow-hidden rounded-md border border-white/[0.06] bg-[oklch(0.09_0.02_270)]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value.previewUrl}
            alt="Upload preview"
            className={cn(
              'w-full object-contain bg-black/20',
              mode === 'floorplan' ? 'aspect-[4/3]' : 'aspect-video',
            )}
          />
          {mode === 'floorplan' ? (
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.12]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
              aria-hidden
            />
          ) : null}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-8">
            <p className="truncate text-[11px] font-medium text-white/90">
              {value.file.name}
            </p>
            <p className="text-[10px] text-white/60">{activeMode.hint}</p>
          </div>
          <button
            type="button"
            onClick={clearUpload}
            disabled={disabled}
            className="absolute end-2 top-2 flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-black/50 text-white transition-colors hover:bg-black/70 disabled:opacity-50"
            aria-label="Remove image"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onClick={() => !disabled && inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            'flex min-h-[140px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-md border border-dashed px-4 py-6 text-center transition-colors',
            'border-white/10 bg-[oklch(0.10_0.03_270)]',
            isDragging && 'border-violet-500/40 bg-violet-500/10',
            disabled && 'pointer-events-none opacity-50',
            !disabled && 'hover:border-white/20 hover:bg-[oklch(0.11_0.03_270)]',
          )}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-white/[0.08] bg-[oklch(0.12_0.03_270)]">
            <ImagePlus className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <p className="text-xs font-medium text-foreground/90">
              Drop image or click to browse
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {activeMode.hint}
            </p>
            <p className="mt-1 text-[10px] text-muted-foreground/80">
              JPEG, PNG, WebP · up to {MAX_SIZE_MB}MB
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.06] px-2.5 py-1 text-[10px] text-muted-foreground">
            <Upload className="h-3 w-3" />
            Structural guide
          </span>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) processFile(file);
          e.target.value = '';
        }}
      />

      {localError ? (
        <p className="text-[11px] text-destructive" role="alert">
          {localError}
        </p>
      ) : null}
    </div>
  );
}
