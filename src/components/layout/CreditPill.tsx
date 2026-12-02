'use client';

import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useTranslations } from 'next-intl';
import { useCredits } from '@/context';
import { TIER_CONFIGS } from '@/types';
import type { SubscriptionTier } from '@/types';
import { cn } from '@/lib/utils';

interface CreditPillProps {
  className?: string;
}

/** Compact balance display for the navbar — reads from global CreditProvider */
export function CreditPill({ className }: CreditPillProps) {
  const t = useTranslations('credits');
  const tTiers = useTranslations('tiers');
  const { balance, consumed, monthlyLimit, tier, isLoading } = useCredits();
  const tierName = tTiers(tier as SubscriptionTier);
  const safeConsumed = consumed ?? 0;
  const safeLimit = monthlyLimit ?? 0;
  const safeBalance = balance ?? 0;
  const usedPercent =
    safeLimit > 0 ? Math.min((safeConsumed / safeLimit) * 100, 100) : 0;

  return (
    <Tooltip>
      <TooltipTrigger
        className={cn(
          'group flex items-center gap-1.5 rounded-full border border-violet-500/25',
          'bg-gradient-to-r from-violet-500/15 via-pink-500/10 to-blue-500/15',
          'px-2.5 py-1 sm:px-3 sm:py-1.5',
          'shadow-[0_0_20px_oklch(0.58_0.24_293/15%)]',
          'transition-all hover:border-violet-500/40 hover:shadow-[0_0_24px_oklch(0.58_0.24_293/25%)]',
          'outline-none select-none cursor-default',
          className,
        )}
        aria-label={
          isLoading
            ? 'Loading credits'
            : `${safeBalance} credits remaining, ${tierName} plan`
        }
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full gradient-brand shrink-0">
          <Zap className="h-3 w-3 text-white" aria-hidden />
        </span>
        <span className="hidden text-[10px] font-medium uppercase tracking-wide text-violet-300/80 sm:inline">
          {t('balance')}
        </span>
        <span className="text-xs font-bold tabular-nums text-foreground sm:text-sm">
          {isLoading ? '—' : safeBalance.toLocaleString()}
        </span>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        align="end"
        className="glass w-56 border-white/10 p-3"
      >
        <p className="text-xs font-semibold text-foreground">{tierName} plan</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {safeConsumed.toLocaleString()} {t('consumed')} · {safeLimit.toLocaleString()} {t('limit')}
        </p>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-violet-500 via-pink-500 to-blue-500"
            initial={false}
            animate={{ width: `${usedPercent}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>
        <p className="mt-1.5 text-xs font-medium text-violet-300">
          {safeBalance.toLocaleString()} {t('balance')}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
