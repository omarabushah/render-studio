'use client';

import { useState, useTransition } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Download,
  ImagePlay,
  LayoutTemplate,
  Loader2,
  Trash2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  deleteProject,
  loadMoreProjects,
} from '@/app/actions/render-pipeline';
import type { RenderHistoryEntry } from '@/lib/render/history';
import { ExportBoardModal } from '@/features/render-studio/ExportBoardModal';

interface ProjectsGridProps {
  initialEntries: RenderHistoryEntry[];
  initialCursor: string | null;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const cardVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96 },
};

export function ProjectsGrid({ initialEntries, initialCursor }: ProjectsGridProps) {
  const [entries, setEntries] = useState(initialEntries);
  const [cursor, setCursor] = useState(initialCursor);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isLoadingMore, startLoadMore] = useTransition();
  const [exportTarget, setExportTarget] = useState<RenderHistoryEntry | null>(null);

  function handleLoadMore() {
    if (!cursor) return;
    setError(null);
    startLoadMore(async () => {
      const page = await loadMoreProjects(cursor);
      if (page.error || !page.entries) {
        setError(page.error ?? 'Could not load more projects.');
        return;
      }
      setEntries((prev) => [...prev, ...page.entries]);
      setCursor(page.nextCursor);
    });
  }

  async function handleDelete(id: string) {
    setDeletingId(id);
    setError(null);
    try {
      const result = await deleteProject(id);
      if (!result.success) {
        setError(result.error ?? 'Could not delete project.');
        return;
      }
      setEntries((prev) => prev.filter((entry) => entry.id !== id));
    } finally {
      setDeletingId(null);
    }
  }

  if (entries.length === 0) {
    return (
      <Card className="border-white/[0.08] gradient-card-bg">
        <CardContent className="flex flex-col items-center justify-center gap-4 py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-teal-500/30 bg-gradient-to-br from-emerald-500/10 to-cyan-500/10">
            <ImagePlay className="h-8 w-8 text-teal-400/60" />
          </div>
          <div>
            <p className="text-sm font-medium">No projects yet</p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Generate your first render and it will appear here with its full settings
            </p>
          </div>
          <Link href="/render-studio">
            <Button className="border-0 font-semibold text-white gradient-brand glow-brand-sm">
              <Sparkles className="me-2 h-4 w-4" />
              Open Render Studio
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : null}

      <motion.div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        initial="hidden"
        animate="visible"
        transition={{ staggerChildren: 0.05 }}
      >
        <AnimatePresence mode="popLayout">
          {entries.map((entry) => (
            <motion.div
              key={entry.id}
              layout
              variants={cardVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              transition={{ duration: 0.25 }}
            >
              <Card className="group overflow-hidden border-white/[0.08] gradient-card-bg transition-colors hover:border-teal-500/30">
                <div className="relative aspect-video overflow-hidden bg-white/[0.03]">
                  {entry.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={entry.imageUrl}
                      alt={entry.prompt.slice(0, 80)}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <AlertTriangle className="h-6 w-6 text-amber-400/50" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />

                  <div className="absolute start-2 top-2 flex gap-1.5">
                    {entry.hd ? (
                      <Badge className="border-0 gradient-brand px-1.5 py-0 text-[10px] text-white">
                        HD
                      </Badge>
                    ) : null}
                    {entry.status === 'failed' ? (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 bg-amber-500/15 px-1.5 py-0 text-[10px] text-amber-300"
                      >
                        Failed
                      </Badge>
                    ) : null}
                  </div>

                  <div className="absolute bottom-2 end-2 flex gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                    {entry.imageUrl ? (
                      <>
                        <a
                          href={entry.imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                          aria-label="Download render"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setExportTarget(entry)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-700/60 bg-black/50 text-violet-300 backdrop-blur-sm transition-colors hover:bg-violet-950/70"
                          aria-label="Export presentation board"
                        >
                          <LayoutTemplate className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleDelete(entry.id)}
                      disabled={deletingId === entry.id}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-destructive/70 disabled:opacity-50"
                      aria-label="Delete project"
                    >
                      {deletingId === entry.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <CardContent className="space-y-2 p-3">
                  <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
                    {entry.prompt}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="border-violet-500/25 bg-violet-500/10 px-1.5 py-0 text-[10px] capitalize text-violet-300"
                    >
                      {entry.style}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="border-pink-500/25 bg-pink-500/10 px-1.5 py-0 text-[10px] capitalize text-pink-300"
                    >
                      {entry.roomType}
                    </Badge>
                    <span className="ms-auto text-[10px] text-muted-foreground">
                      {formatDate(entry.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>
                      {entry.aspectRatio === 'match' ? 'Auto ratio' : entry.aspectRatio}
                      {' · '}
                      {entry.creativity}% creativity
                    </span>
                    <span>{entry.creditsCost} credits</span>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>

      {cursor ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={handleLoadMore}
            disabled={isLoadingMore}
            className={cn('min-w-40 border-white/15', isLoadingMore && 'opacity-70')}
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="me-2 h-4 w-4 animate-spin" />
                Loading…
              </>
            ) : (
              'Load more'
            )}
          </Button>
        </div>
      ) : null}

      {/* Export Presentation Board modal */}
      {exportTarget?.imageUrl && (
        <ExportBoardModal
          isOpen={exportTarget !== null}
          onClose={() => setExportTarget(null)}
          renderUrl={exportTarget.imageUrl}
          aspectRatio={exportTarget.aspectRatio ?? 'match'}
          initialMaterialPalette=""
        />
      )}
    </div>
  );
}
