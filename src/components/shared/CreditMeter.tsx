'use client';

import { motion } from 'framer-motion';
import { Zap, TrendingUp } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useCredits } from '@/context/CreditContext';
import { TIER_CONFIGS } from '@/types';
import { cn } from '@/lib/utils';

interface CreditMeterProps {
  compact?: boolean;
  className?: string;
}

export function CreditMeter({ compact = false, className }: CreditMeterProps) {
  const { balance, consumed, monthlyLimit, tier, isLoading } = useCredits();

  const safeBalance = balance ?? 0;
  const safeConsumed = consumed ?? 0;
  const safeLimit = monthlyLimit ?? 0;
  const usedPercent = safeLimit > 0 ? (safeConsumed / safeLimit) * 100 : 0;
  const tierConfig = TIER_CONFIGS[tier];

  const barColor =
    usedPercent > 90
      ? 'bg-destructive'
      : usedPercent > 70
        ? 'bg-amber-500'
        : 'bg-gradient-to-r from-violet-500 via-pink-500 to-blue-500';

  if (compact) {
    return (
      <Tooltip>
        <TooltipTrigger
          className={cn(
            'flex items-center gap-2 rounded-full px-3 py-1.5 glass cursor-default select-none',
            className,
          )}
        >
          <Zap className="h-3.5 w-3.5 text-violet-400" />
          <span className="text-xs font-semibold tabular-nums">
            {isLoading ? '—' : safeBalance.toLocaleString()}
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="glass border-white/10 p-3 w-52">
          <CreditDetails
            balance={safeBalance}
            consumed={safeConsumed}
            monthlyLimit={safeLimit}
            usedPercent={usedPercent}
            barColor={barColor}
            tierName={tierConfig.name}
          />
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <div className={cn('space-y-2 p-4 rounded-xl glass', className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-violet-400" />
          <span className="text-sm font-medium">Credits</span>
        </div>
        <Badge
          variant="outline"
          className={cn('text-xs border-0 bg-gradient-to-r text-white', tierConfig.color)}
        >
          {tierConfig.name}
        </Badge>
      </div>
      <CreditDetails
        balance={safeBalance}
        consumed={safeConsumed}
        monthlyLimit={safeLimit}
        usedPercent={usedPercent}
        barColor={barColor}
        tierName={tierConfig.name}
      />
    </div>
  );
}

function CreditDetails({
  balance,
  consumed,
  monthlyLimit,
  usedPercent,
  barColor,
  tierName,
}: {
  balance: number;
  consumed: number;
  monthlyLimit: number;
  usedPercent: number;
  barColor: string;
  tierName: string;
}) {
  return (
    <div className="space-y-2 w-full">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{consumed.toLocaleString()} used</span>
        <span>{monthlyLimit.toLocaleString()} total</span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden">
        <motion.div
          className={cn('h-full rounded-full', barColor)}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(usedPercent, 100)}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
      </div>
      <div className="flex items-center gap-1.5">
        <TrendingUp className="h-3 w-3 text-violet-400" />
        <span className="text-xs font-semibold">
          {balance.toLocaleString()} remaining
        </span>
      </div>
    </div>
  );
}
