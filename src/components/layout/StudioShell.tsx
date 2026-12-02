'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface StudioShellProps {
  /** Compact page header (title, credits badge, etc.) */
  header?: ReactNode;
  /** Scrollable control panel — styles, prompts, generate */
  sidebar: ReactNode;
  /** Main canvas — preview, loading, result */
  canvas: ReactNode;
  className?: string;
}

/**
 * Full-viewport studio layout: fixed sidebar + fluid canvas.
 * Used by Render Studio for a professional architectural-tool feel.
 */
export function StudioShell({
  header,
  sidebar,
  canvas,
  className,
}: StudioShellProps) {
  return (
    <div
      className={cn(
        'flex min-h-0 flex-1 flex-col',
        className,
      )}
    >
      {header ? (
        <header className="shrink-0 border-b border-white/[0.06] px-4 py-4 sm:px-6">
          {header}
        </header>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          className={cn(
            'flex shrink-0 flex-col border-white/[0.06] lg:w-[340px] lg:border-e',
            'max-h-[45vh] lg:max-h-none',
          )}
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 lg:py-5">
            {sidebar}
          </div>
        </aside>

        <main className="flex min-h-0 min-h-[320px] flex-1 flex-col bg-[oklch(0.07_0.02_270)] lg:min-h-0">
          <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5 lg:p-6">
            {canvas}
          </div>
        </main>
      </div>
    </div>
  );
}

interface StudioControlSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/** Grouped control block with uppercase section label */
export function StudioControlSection({
  title,
  description,
  children,
  className,
}: StudioControlSectionProps) {
  return (
    <section className={cn('space-y-3', className)}>
      <div>
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground/80">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}
