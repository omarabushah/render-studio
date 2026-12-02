'use client';

import { useState, useEffect, useCallback } from 'react';
import { X, LayoutTemplate, Loader2, Download } from 'lucide-react';
import { cn } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ExportBoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  renderUrl: string;
  /** e.g. "16:9" | "match" */
  aspectRatio: string;
  /** Pre-filled from Project DNA if available */
  initialMaterialPalette?: string;
}

type ExportState = 'idle' | 'exporting' | 'error';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTimestamp(): string {
  return new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// ─── Modal component ──────────────────────────────────────────────────────────

export function ExportBoardModal({
  isOpen,
  onClose,
  renderUrl,
  aspectRatio,
  initialMaterialPalette = '',
}: ExportBoardModalProps) {
  const [projectTitle, setProjectTitle]   = useState('');
  const [architectName, setArchitectName] = useState('');
  const [materialPalette, setMaterialPalette] = useState(initialMaterialPalette);
  const [exportState, setExportState]     = useState<ExportState>('idle');
  const [errorMsg, setErrorMsg]           = useState('');

  // Sync material palette when prop changes (e.g. DNA loaded async)
  useEffect(() => {
    setMaterialPalette(initialMaterialPalette);
  }, [initialMaterialPalette]);

  // Dismiss on Escape key
  useEffect(() => {
    if (!isOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleExport = useCallback(async () => {
    setExportState('exporting');
    setErrorMsg('');

    try {
      const res = await fetch('/api/export-board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          renderUrl,
          projectTitle: projectTitle.trim() || 'Untitled Project',
          architectName: architectName.trim() || 'Anonymous',
          aspectRatio,
          materialPalette: materialPalette.trim(),
          timestamp: formatTimestamp(),
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Export failed (${res.status})`);
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      const slug = (projectTitle.trim() || 'board')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      anchor.download = `presentation-${slug}-${Date.now()}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      setExportState('idle');
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Export failed';
      setErrorMsg(message);
      setExportState('error');
    }
  }, [renderUrl, projectTitle, architectName, aspectRatio, materialPalette, onClose]);

  if (!isOpen) return null;

  return (
    // ── Backdrop ─────────────────────────────────────────────────────────
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      {/* ── Panel ─────────────────────────────────────────────────────── */}
      <div className="relative w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-zinc-800 px-5 py-4">
          <LayoutTemplate className="h-4 w-4 shrink-0 text-violet-400" />
          <h2
            id="export-modal-title"
            className="flex-1 font-mono text-[11px] uppercase tracking-widest text-zinc-200"
          >
            Export Presentation Board
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-600 transition-colors hover:text-zinc-300"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <div className="space-y-4 px-5 py-5">
          {/* Preview thumbnail */}
          <div className="overflow-hidden rounded border border-zinc-800 bg-zinc-900">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={renderUrl}
              alt="Render preview"
              className="aspect-video w-full object-cover opacity-80"
            />
          </div>

          {/* Project Title */}
          <label className="block space-y-1.5">
            <span className="font-mono text-[9px] uppercase tracking-widest text-zinc-500">
              Project title
            </span>
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g., Villa Azur — Living Wing"
              className="w-full rounded border border-zinc-800 bg-zinc-900/60 px-3 py-2 font-mono text-sm text-zinc-200 placeholder-zinc-700 transition-colors focus:border-zinc-500 focus:outline-none"
            />
          </label>

          {/* Architect Name */}
          <label className="block space-y-1.5">
            <span className="font-mono text-[9px] uppercase tracking-widest text-zinc-500">
              Architect name
            </span>
            <input
              type="text"
              value={architectName}
              onChange={(e) => setArchitectName(e.target.value)}
              maxLength={80}
              placeholder="e.g., Omar W. Architects"
              className="w-full rounded border border-zinc-800 bg-zinc-900/60 px-3 py-2 font-mono text-sm text-zinc-200 placeholder-zinc-700 transition-colors focus:border-zinc-500 focus:outline-none"
            />
          </label>

          {/* Material Palette (editable — pre-filled from DNA) */}
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-widest text-zinc-500">
              Material palette
              {initialMaterialPalette && (
                <span className="rounded border border-violet-900/50 bg-violet-950/40 px-1.5 py-px text-[8px] text-violet-500">
                  from DNA
                </span>
              )}
            </span>
            <input
              type="text"
              value={materialPalette}
              onChange={(e) => setMaterialPalette(e.target.value)}
              maxLength={120}
              placeholder="e.g., Warm wood & marble (optional)"
              className="w-full rounded border border-zinc-800 bg-zinc-900/60 px-3 py-2 font-mono text-sm text-zinc-200 placeholder-zinc-700 transition-colors focus:border-zinc-500 focus:outline-none"
            />
          </label>

          {/* Metadata preview row */}
          <div className="flex items-center gap-2 rounded border border-zinc-800/60 bg-zinc-900/30 px-3 py-2">
            <span className="font-mono text-[9px] uppercase tracking-widest text-zinc-600">
              Title plate preview
            </span>
            <div className="ml-auto flex items-center gap-2">
              <span className="font-mono text-[9px] text-zinc-500">
                {aspectRatio === 'match' ? 'Auto Ratio' : aspectRatio.toUpperCase()}
              </span>
              <span className="text-zinc-700">·</span>
              <span className="font-mono text-[9px] text-zinc-600">{formatTimestamp()}</span>
            </div>
          </div>

          {/* Error */}
          {exportState === 'error' && (
            <p className="rounded border border-red-900/40 bg-red-950/30 px-3 py-2 font-mono text-[10px] text-red-400">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-zinc-800 px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-800 px-4 py-2 font-mono text-[10px] uppercase tracking-widest text-zinc-500 transition-colors hover:border-zinc-600 hover:text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exportState === 'exporting'}
            className={cn(
              'flex items-center gap-2 rounded border px-4 py-2 font-mono text-[10px] uppercase tracking-widest transition-all',
              exportState === 'exporting'
                ? 'cursor-not-allowed border-zinc-700 text-zinc-600'
                : 'border-violet-700 bg-violet-950/60 text-violet-300 hover:border-violet-500 hover:text-violet-100',
            )}
          >
            {exportState === 'exporting' ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                Composing…
              </>
            ) : (
              <>
                <Download className="h-3 w-3" />
                Download PNG
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
