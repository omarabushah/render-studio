'use client';

import { useState, useEffect, useCallback } from 'react';
import { Dna, Check, Loader2, X, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  loadDnaPresetAction,
  saveDnaPresetAction,
} from '@/app/actions/dna-preset';
import type { DnaPresetData } from '@/lib/render/dna-preset';

// ─── Quick-pick chips per field ──────────────────────────────────────────────

const MATERIAL_CHIPS = [
  'Warm wood & marble',
  'Concrete & steel',
  'White & chrome',
  'Terracotta & linen',
  'Dark walnut & brass',
];

const LIGHTING_CHIPS = [
  'Soft morning light',
  'Golden hour glow',
  'Studio neutral 5500K',
  'Dramatic shadow contrast',
  'Overcast diffuse',
];

const CAMERA_CHIPS = [
  'Eye-level frontal',
  '45° perspective',
  'Low worm\'s eye',
  'High bird\'s eye',
  'Overhead plan',
];

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface DnaValues {
  materialPalette: string;
  lightingStyle: string;
  cameraAngle: string;
}

const EMPTY_DNA: DnaValues = {
  materialPalette: '',
  lightingStyle: '',
  cameraAngle: '',
};

function presetToValues(
  preset: DnaPresetData | null | undefined,
): DnaValues {
  return {
    materialPalette: preset?.defaultMaterialPalette ?? '',
    lightingStyle: preset?.defaultLightingStyle ?? '',
    cameraAngle: preset?.defaultCameraAngle ?? '',
  };
}

function valuesToPreset(v: DnaValues): DnaPresetData {
  return {
    defaultMaterialPalette: v.materialPalette || null,
    defaultLightingStyle: v.lightingStyle || null,
    defaultCameraAngle: v.cameraAngle || null,
  };
}

// ─── DnaPanel component ───────────────────────────────────────────────────────

interface DnaPanelProps {
  /** Called whenever saved DNA changes so the Studio can show injected tags */
  onDnaChange?: (dna: DnaValues) => void;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function DnaPanel({ onDnaChange }: DnaPanelProps) {
  const [draft, setDraft] = useState<DnaValues>(EMPTY_DNA);
  const [saved, setSaved] = useState<DnaValues>(EMPTY_DNA);
  const [isOpen, setIsOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // ── Load on mount ────────────────────────────────────────────────────────
  useEffect(() => {
    loadDnaPresetAction()
      .then((res) => {
        if (res.success && res.preset) {
          const vals = presetToValues(res.preset);
          setDraft(vals);
          setSaved(vals);
          onDnaChange?.(vals);
          if (vals.materialPalette || vals.lightingStyle || vals.cameraAngle) {
            setIsOpen(true);
          }
        }
      })
      .finally(() => setIsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Save handler ─────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    setSaveState('saving');
    setErrorMsg('');

    const res = await saveDnaPresetAction(valuesToPreset(draft));
    if (res.success) {
      const vals = presetToValues(res.preset);
      setSaved(vals);
      onDnaChange?.(vals);
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 2000);
    } else {
      setErrorMsg(res.error);
      setSaveState('error');
    }
  }, [draft, onDnaChange]);

  // ── Derived flags ─────────────────────────────────────────────────────────
  const isDirty =
    draft.materialPalette !== saved.materialPalette ||
    draft.lightingStyle !== saved.lightingStyle ||
    draft.cameraAngle !== saved.cameraAngle;

  const hasActiveDna =
    saved.materialPalette || saved.lightingStyle || saved.cameraAngle;

  // ── Field update helper ──────────────────────────────────────────────────
  const setField = (key: keyof DnaValues, value: string) =>
    setDraft((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="rounded border border-zinc-800 bg-zinc-950/40">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-zinc-900/60"
      >
        <Dna className="h-3 w-3 shrink-0 text-violet-400" />
        <span className="flex-1 font-mono text-[10px] uppercase tracking-widest text-zinc-300">
          Project DNA
        </span>

        {hasActiveDna && !isOpen && (
          <span className="rounded-full border border-violet-800/60 bg-violet-950/50 px-1.5 py-px font-mono text-[9px] uppercase tracking-widest text-violet-400">
            Active
          </span>
        )}

        {isLoading ? (
          <Loader2 className="h-3 w-3 animate-spin text-zinc-600" />
        ) : isOpen ? (
          <ChevronUp className="h-3 w-3 text-zinc-600" />
        ) : (
          <ChevronDown className="h-3 w-3 text-zinc-600" />
        )}
      </button>

      {/* ── Active DNA chips (collapsed summary) ──────────────────────────── */}
      {!isOpen && hasActiveDna && (
        <div className="flex flex-wrap gap-1.5 border-t border-zinc-800/60 px-3 py-2">
          {saved.materialPalette && (
            <DnaChip label={saved.materialPalette} color="violet" />
          )}
          {saved.lightingStyle && (
            <DnaChip label={saved.lightingStyle} color="amber" />
          )}
          {saved.cameraAngle && (
            <DnaChip label={saved.cameraAngle} color="sky" />
          )}
        </div>
      )}

      {/* ── Expanded editor ───────────────────────────────────────────────── */}
      {isOpen && (
        <div className="border-t border-zinc-800/60 px-3 py-3 space-y-4">
          <DnaField
            label="Material palette"
            value={draft.materialPalette}
            onChange={(v) => setField('materialPalette', v)}
            chips={MATERIAL_CHIPS}
            placeholder="e.g., Brushed brass, honed marble, dark oak…"
            color="violet"
          />
          <DnaField
            label="Lighting style"
            value={draft.lightingStyle}
            onChange={(v) => setField('lightingStyle', v)}
            chips={LIGHTING_CHIPS}
            placeholder="e.g., Warm ambient, 5500K natural diffuse…"
            color="amber"
          />
          <DnaField
            label="Camera angle"
            value={draft.cameraAngle}
            onChange={(v) => setField('cameraAngle', v)}
            chips={CAMERA_CHIPS}
            placeholder="e.g., 1.6m eye-level, slight Dutch angle…"
            color="sky"
          />

          {/* ── Save row ───────────────────────────────────────────────── */}
          <div className="flex items-center justify-between gap-2 pt-1">
            {saveState === 'error' ? (
              <p className="font-mono text-[9px] text-red-400 uppercase tracking-widest">
                {errorMsg}
              </p>
            ) : saveState === 'saved' ? (
              <p className="flex items-center gap-1 font-mono text-[9px] text-emerald-400 uppercase tracking-widest">
                <Check className="h-3 w-3" />
                DNA saved
              </p>
            ) : (
              <p className="font-mono text-[9px] text-zinc-600 uppercase tracking-widest">
                {isDirty ? 'Unsaved changes' : 'Saved'}
              </p>
            )}

            <button
              type="button"
              disabled={!isDirty || saveState === 'saving'}
              onClick={() => void handleSave()}
              className={cn(
                'flex items-center gap-1.5 rounded border px-3 py-1.5 font-mono text-[9px] uppercase tracking-widest transition-all',
                isDirty && saveState !== 'saving'
                  ? 'border-violet-700 bg-violet-950/60 text-violet-300 hover:border-violet-500 hover:text-violet-100'
                  : 'cursor-not-allowed border-zinc-800 text-zinc-600',
              )}
            >
              {saveState === 'saving' && (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              )}
              Save DNA
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

type ChipColor = 'violet' | 'amber' | 'sky';

const COLOR_MAP: Record<ChipColor, { chip: string; active: string }> = {
  violet: {
    chip: 'border-violet-900/60 text-violet-500 hover:border-violet-700 hover:text-violet-300',
    active: 'border-violet-700 bg-violet-950/60 text-violet-200',
  },
  amber: {
    chip: 'border-amber-900/60 text-amber-600 hover:border-amber-700 hover:text-amber-300',
    active: 'border-amber-700 bg-amber-950/60 text-amber-200',
  },
  sky: {
    chip: 'border-sky-900/60 text-sky-600 hover:border-sky-700 hover:text-sky-300',
    active: 'border-sky-700 bg-sky-950/60 text-sky-200',
  },
};

interface DnaFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  chips: string[];
  placeholder: string;
  color: ChipColor;
}

function DnaField({ label, value, onChange, chips, placeholder, color }: DnaFieldProps) {
  const colors = COLOR_MAP[color];

  return (
    <div className="space-y-1.5">
      <p className="font-mono text-[9px] uppercase tracking-widest text-zinc-500">{label}</p>

      {/* Quick-pick chips */}
      <div className="flex flex-wrap gap-1">
        {chips.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onChange(value === chip ? '' : chip)}
            className={cn(
              'rounded border px-2 py-0.5 font-mono text-[9px] transition-all',
              value === chip ? colors.active : colors.chip,
            )}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Free-form override */}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded border border-zinc-800 bg-zinc-950/50 px-2.5 py-1.5 font-mono text-[10px] text-zinc-300 placeholder-zinc-700 transition-colors focus:border-zinc-500 focus:outline-none"
      />
    </div>
  );
}

interface DnaChipProps {
  label: string;
  color: ChipColor;
}

function DnaChip({ label, color }: DnaChipProps) {
  const colors = COLOR_MAP[color];
  return (
    <span
      className={cn(
        'rounded border px-2 py-0.5 font-mono text-[9px]',
        colors.active,
      )}
    >
      {label}
    </span>
  );
}
