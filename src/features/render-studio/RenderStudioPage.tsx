'use client';

import { RenderStudio } from './RenderStudio';

/** Full-viewport route wrapper for /render-studio */
export function RenderStudioPage() {
  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col sm:h-[calc(100vh-4rem)]">
      <RenderStudio />
    </div>
  );
}
