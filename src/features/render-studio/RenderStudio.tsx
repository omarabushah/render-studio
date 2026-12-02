'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ImagePlay,
  Wand2,
  Download,
  LayoutTemplate,
  Loader2,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  ScanSearch,
  Plus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  StudioControlSection,
  StudioShell,
} from '@/components/layout/StudioShell';
import { useCredits } from '@/context';
import { CREDIT_COSTS } from '@/types';
import { cn } from '@/lib/utils';
import { ImageDropZone } from './components/ImageDropZone';
import DnaPanel, { type DnaValues } from './DnaPanel';
import { ExportBoardModal } from './ExportBoardModal';
import { generateRenderAction } from '@/app/actions/render-pipeline';
import { analyzeStructuralGuide } from '@/app/actions/analyze-image';
import {
  RENDER_STYLES,
  ROOM_TYPES,
  type RenderStyle,
  type RoomType,
  type UploadedImage,
} from './types';

const CREDIT_ACTION = 'render_hd' as const;

const PROMPT_PRESETS = [
  {
    label: 'Minimalist',
    value: 'Minimalist concrete interior, soft morning light, walnut furniture, muted palette.',
  },
  {
    label: 'Industrial',
    value: 'Raw industrial loft, exposed brick and steel beams, Edison bulbs, weathered oak floors.',
  },
  {
    label: 'Luxury',
    value: 'High-end luxury interior, marble surfaces, bespoke millwork, warm ambient lighting.',
  },
] as const;

/** Mirrors RENDER_ASPECT_RATIOS in pipeline.ts (server-only). */
const ASPECT_RATIOS = ['match', '1:1', '4:3', '16:9', '4:5'] as const;
type AspectRatio = (typeof ASPECT_RATIOS)[number];

const ASPECT_RATIO_LABELS: Record<AspectRatio, string> = {
  match: 'Match input',
  '1:1': '1:1',
  '4:3': '4:3',
  '16:9': '16:9',
  '4:5': '4:5',
};

const CANVAS_ASPECT_CLASS: Record<AspectRatio, string> = {
  match: 'aspect-video',
  '1:1': 'aspect-square',
  '4:3': 'aspect-[4/3]',
  '16:9': 'aspect-video',
  '4:5': 'aspect-[4/5]',
};

const controlInputClass =
  'w-full rounded-md border border-white/[0.06] bg-[oklch(0.10_0.03_270)] px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-violet-500/40 disabled:opacity-60';

const optionButtonClass = (active: boolean) =>
  cn(
    'rounded-md border px-2.5 py-2 text-xs font-medium capitalize transition-colors disabled:opacity-50',
    active
      ? 'border-violet-500/40 bg-violet-500/15 text-violet-200'
      : 'border-white/[0.06] bg-[oklch(0.10_0.03_270)] text-muted-foreground hover:border-white/10 hover:text-foreground',
  );

function creativityLabel(value: number): string {
  if (value <= 25) return 'Faithful';
  if (value <= 60) return 'Balanced';
  return 'Imaginative';
}

export function RenderStudio() {
  const { canAfford, balance, syncBillingFromServer } = useCredits();

  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<RenderStyle>('photorealistic');
  const [room, setRoom] = useState<RoomType>('living');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('match');
  const [creativity, setCreativity] = useState(50);
  const [upload, setUpload] = useState<UploadedImage | null>(null);
  const [styleUpload, setStyleUpload] = useState<UploadedImage | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [detectedSpecs, setDetectedSpecs] = useState<string[]>([]);
  const [specsRaw, setSpecsRaw] = useState<string>('');
  const [specsError, setSpecsError] = useState<string | null>(null);
  const [specsExpanded, setSpecsExpanded] = useState(true);
  const [dnaValues, setDnaValues] = useState<DnaValues>({
    materialPalette: '',
    lightingStyle: '',
    cameraAngle: '',
  });
  const [showExportModal, setShowExportModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cost = CREDIT_COSTS[CREDIT_ACTION];
  const affordable = canAfford(CREDIT_ACTION);
  const canGenerate =
    affordable && !isGenerating && prompt.trim().length > 0 && upload !== null;

  useEffect(() => {
    return () => {
      if (upload?.previewUrl) URL.revokeObjectURL(upload.previewUrl);
    };
  }, [upload?.previewUrl]);

  useEffect(() => {
    return () => {
      if (styleUpload?.previewUrl) URL.revokeObjectURL(styleUpload.previewUrl);
    };
  }, [styleUpload?.previewUrl]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }

  async function handleAnalyze() {
    if (!upload || isAnalyzing) return;
    setIsAnalyzing(true);
    setSpecsError(null);
    setDetectedSpecs([]);
    setSpecsRaw('');
    try {
      const formData = new FormData();
      formData.append('image', upload.file);
      const result = await analyzeStructuralGuide(formData);
      if (!result.success) {
        setSpecsError(result.error);
        return;
      }
      setDetectedSpecs(result.specs.items);
      setSpecsRaw(result.specs.raw);
      setSpecsExpanded(true);
      if (result.specs.items.length === 0) {
        setSpecsError('No text or measurements detected in this image.');
      }
    } catch {
      setSpecsError('Analysis failed. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  function appendSpecToPrompt(spec: string) {
    setPrompt((prev) =>
      prev.trim() ? `${prev.trimEnd()}\n${spec}` : spec,
    );
  }

  function appendAllSpecs() {
    if (detectedSpecs.length === 0) return;
    const block = detectedSpecs.join(', ');
    setPrompt((prev) =>
      prev.trim() ? `${prev.trimEnd()} ${block}` : block,
    );
  }

  async function handleGenerate() {
    if (!canGenerate || !upload) return;

    setIsGenerating(true);
    setError(null);
    setResultUrl(null);
    showToast(`Render initiated with ${creativity}% creativity.`);

    try {
      const formData = new FormData();
      formData.append('image', upload.file);
      formData.append('prompt', prompt);
      formData.append('style', style);
      formData.append('roomType', room);
      formData.append('hd', 'true');
      formData.append('creativity', String(creativity));
      formData.append('aspectRatio', aspectRatio);
      if (styleUpload) {
        formData.append('styleReference', styleUpload.file);
      }

      const response = await generateRenderAction(formData);

      if (!response.success) {
        if (response.code === 'INSUFFICIENT_CREDITS') {
          setError(`Not enough credits. Need ${cost}, have ${balance}.`);
        } else {
          setError(response.error);
        }
        return;
      }

      setResultUrl(response.result.imageUrl);
      showToast(
        `Render complete — ${(response.result.remainingBalance ?? 0).toLocaleString()} credits remaining.`,
      );
    } catch {
      setError('Something went wrong while rendering. Please try again.');
    } finally {
      await syncBillingFromServer();
      setIsGenerating(false);
    }
  }

  async function handleDownload() {
    if (!resultUrl || isDownloading) return;
    setIsDownloading(true);
    try {
      const res = await fetch(resultUrl);
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `render-${style}-${room}-${Date.now()}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(resultUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <>
      <AnimatePresence>
        {toast ? (
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-x-0 top-20 z-[60] mx-auto flex w-fit items-center gap-2 rounded-full border border-white/10 bg-[oklch(0.12_0.03_280/95%)] px-4 py-2 text-sm shadow-lg backdrop-blur-md"
            role="status"
            aria-live="polite"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-violet-400" />
            <span className="text-foreground/90">{toast}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <StudioShell
        header={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg gradient-brand glow-brand-sm sm:h-10 sm:w-10">
              <ImagePlay className="h-4 w-4 text-white sm:h-[18px] sm:w-[18px]" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-semibold tracking-tight sm:text-lg">
                Render Studio
              </h1>
              <p className="text-xs text-muted-foreground">
                Upload a structural guide, configure settings, generate HD output
              </p>
            </div>
            <Badge
              variant="outline"
              className="ms-auto shrink-0 border-white/10 bg-[oklch(0.10_0.03_270)] text-xs font-normal text-muted-foreground"
            >
              HD · {cost} credits
            </Badge>
          </div>
        }
        sidebar={
          <div className="space-y-6">
            <StudioControlSection title="Reference images">
              <div className="space-y-3">
                {/* 1. Structural Guide */}
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    1 · Structural guide
                  </p>
                  <ImageDropZone
                    value={upload}
                    onChange={(v) => {
                      setUpload(v);
                      if (!v) {
                        setDetectedSpecs([]);
                        setSpecsRaw('');
                        setSpecsError(null);
                      }
                    }}
                    disabled={isGenerating}
                  />
                  {upload && (
                    <button
                      type="button"
                      disabled={isAnalyzing || isGenerating}
                      onClick={() => void handleAnalyze()}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded border border-zinc-800 bg-zinc-950/50 px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isAnalyzing ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Scanning…
                        </>
                      ) : (
                        <>
                          <ScanSearch className="h-3 w-3" />
                          Scan for dimensions &amp; labels
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* 2. Style Reference */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                      2 · Style reference
                    </p>
                    <span className="rounded border border-zinc-800 px-1.5 py-px font-mono text-[9px] uppercase tracking-widest text-zinc-600">
                      Optional
                    </span>
                  </div>
                  <ImageDropZone
                    value={styleUpload}
                    onChange={setStyleUpload}
                    disabled={isGenerating}
                  />
                  {!styleUpload && (
                    <p className="text-[10px] leading-snug text-zinc-600">
                      Mood board, material sample, or finished room whose palette
                      and finish quality will guide the output.
                    </p>
                  )}
                </div>
              </div>
            </StudioControlSection>

            <StudioControlSection title="Prompt">
              {/* Quick Presets */}
              <div className="mb-2 flex flex-wrap gap-1.5">
                {PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setPrompt(prompt.trim() ? `${prompt.trimEnd()} ${preset.value}` : preset.value)}
                    className="rounded border border-zinc-800 bg-zinc-950/50 px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200 disabled:pointer-events-none disabled:opacity-40"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <textarea
                id="render-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                disabled={isGenerating}
                placeholder="e.g., Minimalist concrete interior, soft morning light, walnut furniture..."
                className="w-full min-h-[88px] resize-y rounded-md border border-zinc-800 bg-zinc-950/50 px-3 py-2 font-mono text-sm text-foreground placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-60"
              />
            </StudioControlSection>

            {/* Detected Specs panel */}
            {(detectedSpecs.length > 0 || specsError) && (
              <div className="rounded-md border border-zinc-800 bg-zinc-950/50">
                <button
                  type="button"
                  onClick={() => setSpecsExpanded((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2"
                >
                  <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                    Detected specs
                    {detectedSpecs.length > 0 && (
                      <span className="ml-2 rounded border border-zinc-700 px-1 py-px text-[9px] text-zinc-500">
                        {detectedSpecs.length}
                      </span>
                    )}
                  </span>
                  <span className="text-zinc-600">
                    {specsExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>

                {specsExpanded && (
                  <div className="border-t border-zinc-800 px-3 pb-3 pt-2">
                    {specsError && detectedSpecs.length === 0 ? (
                      <p className="font-mono text-[10px] text-zinc-600">{specsError}</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {detectedSpecs.map((spec, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => appendSpecToPrompt(spec)}
                              title="Click to append to prompt"
                              className="group flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                            >
                              {spec}
                              <Plus className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-100" />
                            </button>
                          ))}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between">
                          <p className="font-mono text-[9px] text-zinc-700">
                            Click a spec to append · editable in prompt above
                          </p>
                          <button
                            type="button"
                            onClick={appendAllSpecs}
                            className="font-mono text-[9px] uppercase tracking-widest text-zinc-600 hover:text-zinc-300 transition-colors"
                          >
                            Add all
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}

            <StudioControlSection title="Style preset">
              <div className="grid grid-cols-2 gap-1.5">
                {RENDER_STYLES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setStyle(s)}
                    className={optionButtonClass(style === s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </StudioControlSection>

            <StudioControlSection title="Room type">
              <div className="grid grid-cols-2 gap-1.5">
                {ROOM_TYPES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setRoom(r)}
                    className={optionButtonClass(room === r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </StudioControlSection>

            <StudioControlSection
              title="Output ratio"
              description="Models without ratio controls follow the source image."
            >
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setAspectRatio(ratio)}
                    className={optionButtonClass(aspectRatio === ratio)}
                  >
                    {ASPECT_RATIO_LABELS[ratio]}
                  </button>
                ))}
              </div>
            </StudioControlSection>

            <StudioControlSection title="Project DNA">
              <DnaPanel onDnaChange={setDnaValues} />
            </StudioControlSection>

            <StudioControlSection
              title="Creativity"
              description="Low preserves structure; high reimagines the space."
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {creativityLabel(creativity)}
                  </span>
                  <span className="tabular-nums text-xs font-medium text-foreground">
                    {creativity}%
                  </span>
                </div>
                <input
                  id="creativity-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={creativity}
                  disabled={isGenerating}
                  onChange={(e) => setCreativity(Number(e.target.value))}
                  className="w-full accent-violet-500 disabled:opacity-50"
                />
              </div>
            </StudioControlSection>

            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              {/* Injected DNA — read-only preview of what will be added to the prompt */}
              {(dnaValues.materialPalette ||
                dnaValues.lightingStyle ||
                dnaValues.cameraAngle) && (
                <div className="space-y-1.5 rounded border border-violet-900/40 bg-violet-950/20 px-2.5 py-2">
                  <p className="font-mono text-[9px] uppercase tracking-widest text-violet-600">
                    Injected DNA
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {dnaValues.materialPalette && (
                      <span className="rounded border border-violet-800/50 bg-violet-950/60 px-1.5 py-0.5 font-mono text-[9px] text-violet-300">
                        {dnaValues.materialPalette}
                      </span>
                    )}
                    {dnaValues.lightingStyle && (
                      <span className="rounded border border-amber-800/50 bg-amber-950/60 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                        {dnaValues.lightingStyle}
                      </span>
                    )}
                    {dnaValues.cameraAngle && (
                      <span className="rounded border border-sky-800/50 bg-sky-950/60 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                        {dnaValues.cameraAngle}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <AnimatePresence>
                {error ? (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-2 overflow-hidden rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    role="alert"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {error}
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <Button
                type="button"
                onClick={handleGenerate}
                disabled={!canGenerate}
                className={cn(
                  'h-10 w-full border-0 text-sm font-semibold text-white gradient-brand glow-brand-sm',
                  !canGenerate && 'cursor-not-allowed opacity-50',
                )}
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    Generating…
                  </>
                ) : (
                  <>
                    <Wand2 className="me-2 h-4 w-4" />
                    Generate HD · {cost} credits
                  </>
                )}
              </Button>

              {!upload && prompt.trim() ? (
                <p className="text-center text-[11px] text-muted-foreground">
                  Upload a source image to enable generation
                </p>
              ) : null}
            </div>
          </div>
        }
        canvas={
          <div className="flex min-h-0 flex-1 flex-col rounded-lg border border-white/[0.06] bg-[oklch(0.09_0.02_270)]">
            <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                Canvas
              </span>
              {isGenerating ? (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Processing
                </span>
              ) : resultUrl ? (
                <Badge className="border-0 bg-violet-500/20 text-[10px] font-normal text-violet-200">
                  HD · {ASPECT_RATIO_LABELS[aspectRatio]}
                </Badge>
              ) : null}
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
              <AnimatePresence mode="wait">
                {isGenerating ? (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex flex-col items-center gap-5"
                  >
                    <div className="relative h-16 w-16">
                      <div className="absolute inset-0 animate-ping rounded-full gradient-brand opacity-15" />
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full gradient-brand">
                        <Sparkles className="h-7 w-7 animate-pulse text-white" />
                      </div>
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-medium">Rendering in HD</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        This may take up to a minute
                      </p>
                    </div>
                    <div className="h-0.5 w-40 overflow-hidden rounded-full bg-white/[0.06]">
                      <motion.div
                        className="h-full rounded-full gradient-brand"
                        initial={{ width: '0%' }}
                        animate={{ width: '100%' }}
                        transition={{ duration: 2.2, ease: 'easeInOut' }}
                      />
                    </div>
                  </motion.div>
                ) : resultUrl ? (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex w-full max-w-4xl flex-col gap-4"
                  >
                    <div className="relative overflow-hidden rounded-md border border-white/[0.06]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resultUrl}
                        alt="Generated render"
                        className={cn(
                          'w-full object-contain bg-black/20',
                          CANVAS_ASPECT_CLASS[aspectRatio],
                        )}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDownload()}
                        disabled={isDownloading}
                        className={cn(
                          'inline-flex h-8 items-center gap-2 rounded-md border border-white/[0.08]',
                          'bg-[oklch(0.10_0.03_270)] px-3 text-xs font-medium text-foreground',
                          'transition-colors hover:bg-white/[0.06] disabled:opacity-50',
                        )}
                      >
                        {isDownloading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Download
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowExportModal(true)}
                        className={cn(
                          'inline-flex h-8 items-center gap-2 rounded-md border border-violet-800/60',
                          'bg-violet-950/40 px-3 text-xs font-medium text-violet-300',
                          'transition-colors hover:border-violet-600 hover:text-violet-100',
                        )}
                      >
                        <LayoutTemplate className="h-4 w-4" />
                        Export Board
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="flex max-w-sm flex-col items-center gap-3 text-center"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-white/10 bg-[oklch(0.10_0.03_270)]">
                      <ImagePlay className="h-6 w-6 text-muted-foreground/50" />
                    </div>
                    <p className="text-sm font-medium text-foreground/90">
                      Output preview
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Configure controls on the left and generate to preview your
                      architectural render here
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        }
      />

      {/* Export Presentation Board modal */}
      {resultUrl && (
        <ExportBoardModal
          isOpen={showExportModal}
          onClose={() => setShowExportModal(false)}
          renderUrl={resultUrl}
          aspectRatio={aspectRatio}
          initialMaterialPalette={dnaValues.materialPalette}
        />
      )}
    </>
  );
}
