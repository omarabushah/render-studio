'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Zap, ArrowUpRight, Clock } from 'lucide-react';
import { LegacyAccountLink } from '@/components/auth/LegacyAccountLink';
import { CancelSubscriptionButton } from '@/components/billing/CancelSubscriptionButton';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Link } from '@/i18n/navigation';
import { useCredits } from '@/context/CreditContext';
import { isPaidActiveTier, msUntilNextRefill, REFILL_INTERVAL_MS } from '@/lib/subscriptions';
import { TIER_CONFIGS, CREDIT_COSTS, type CreditAction } from '@/types';
import { cn } from '@/lib/utils';

const ACTION_LABELS: Record<CreditAction, string> = {
  render_standard: 'Std. Render',
  render_hd: 'HD Render',
  floor_plan_generate: 'Floor Plan',
  floor_plan_edit: 'Edit Plan',
  concept_generate: 'Concept',
  concept_variation: 'Variation',
  inspiration_save: 'Save',
};

export function CreditDashboard() {
  const { balance, consumed, monthlyLimit, tier, lastRefillTimestamp, transactions } =
    useCredits();

  const [billingMeta, setBillingMeta] = useState<{
    autoRenew: boolean;
    currentPeriodEnd: number | null;
    hasAccess: boolean;
  } | null>(null);

  useEffect(() => {
    void fetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data === 'object') {
          setBillingMeta({
            autoRenew: data.autoRenew !== false,
            currentPeriodEnd: data.currentPeriodEnd ?? null,
            hasAccess: data.hasAccess === true,
          });
        }
      })
      .catch(() => {});
  }, [tier]);

  const safeBalance = balance ?? 0;
  const safeConsumed = consumed ?? 0;
  const safeLimit = monthlyLimit ?? 0;
  const usedPercent = safeLimit > 0 ? (safeConsumed / safeLimit) * 100 : 0;
  const tierConfig = TIER_CONFIGS[tier];
  const showRollingRefill = !isPaidActiveTier(tier);
  const showSubscriptionControls =
    isPaidActiveTier(tier) && (billingMeta?.hasAccess ?? true);
  const msLeft = msUntilNextRefill(lastRefillTimestamp);
  const hoursUntilRefill = Math.ceil(msLeft / (1000 * 60 * 60));
  const minutesUntilRefill = Math.ceil(msLeft / (1000 * 60));
  const recentTransactions = transactions.slice(-5).reverse();

  const nextTiers = (['starter', 'pro', 'agency'] as const).filter((t) => t !== tier);

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Credits & Usage</h2>
      <LegacyAccountLink />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Main credit card */}
        <Card className="lg:col-span-2 border-white/8 gradient-card-bg">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="h-4 w-4 text-violet-400" />
                {showRollingRefill ? 'Rolling Credits (24h)' : 'Plan Credits'}
              </CardTitle>
              <Badge
                className={cn('border-0 bg-gradient-to-r text-white text-xs', tierConfig.color)}
              >
                {tierConfig.name} — ${tierConfig.priceUsd}/mo
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-end gap-2">
              <span className="text-4xl font-bold tabular-nums gradient-brand-text">
                {safeBalance.toLocaleString()}
              </span>
              <span className="text-sm text-muted-foreground mb-1">
                / {safeLimit.toLocaleString()} credits
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-3 w-full rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className={cn(
                    'h-full rounded-full',
                    usedPercent > 90
                      ? 'bg-destructive'
                      : 'bg-gradient-to-r from-violet-500 via-pink-500 to-blue-500',
                  )}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(usedPercent, 100)}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{safeConsumed.toLocaleString()} used</span>
                {showRollingRefill ? (
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    <span>
                      Refills in{' '}
                      {hoursUntilRefill >= 1
                        ? `${hoursUntilRefill}h`
                        : `${minutesUntilRefill}m`}{' '}
                      ({Math.round(REFILL_INTERVAL_MS / 3_600_000)}h cycle)
                    </span>
                  </div>
                ) : (
                  <span>Monthly plan allowance</span>
                )}
              </div>
            </div>

            {/* Credit cost reference */}
            <Separator className="bg-white/8" />
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {(Object.entries(CREDIT_COSTS) as [CreditAction, number][]).map(
                ([action, cost]) => (
                  <div
                    key={action}
                    className="flex flex-col items-center gap-0.5 rounded-lg bg-white/5 px-2 py-2"
                  >
                    <span className="text-[10px] text-muted-foreground text-center leading-tight">
                      {ACTION_LABELS[action]}
                    </span>
                    <span className="text-xs font-bold text-violet-400">{cost}cr</span>
                  </div>
                ),
              )}
            </div>
          </CardContent>
        </Card>

        {/* Upgrade CTA & recent transactions */}
        <div className="space-y-4">
          {showSubscriptionControls && (
            <Card className="border-white/8 gradient-card-bg">
              <CardContent className="p-4 space-y-3">
                <p className="text-sm font-semibold">Subscription</p>
                <p className="text-xs text-muted-foreground">
                  Monthly billing via Tranzila. Cancel anytime — you keep credits until your
                  period ends.
                </p>
                <CancelSubscriptionButton
                  autoRenew={billingMeta?.autoRenew ?? true}
                  currentPeriodEnd={billingMeta?.currentPeriodEnd}
                />
              </CardContent>
            </Card>
          )}

          {/* Upgrade card */}
          {tier !== 'agency' && (
            <Card className="border-white/8 gradient-card-bg overflow-hidden relative">
              <div className="absolute inset-0 opacity-10 bg-gradient-to-br from-violet-500 via-pink-500 to-blue-500" />
              <CardContent className="relative p-4 space-y-3">
                <p className="text-sm font-semibold">Unlock More Credits</p>
                <div className="space-y-2">
                  {nextTiers.slice(0, 2).map((t) => {
                    const cfg = TIER_CONFIGS[t];
                    return (
                      <Link
                        key={t}
                        href={`/checkout?tier=${t}`}
                        className={cn(
                          'w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-all',
                          'bg-gradient-to-r text-white hover:opacity-90',
                          cfg.color,
                        )}
                      >
                        <span>
                          {cfg.name} — ${cfg.priceUsd}/mo
                        </span>
                        <span className="flex items-center gap-0.5 opacity-80">
                          {cfg.monthlyCredits.toLocaleString()}cr
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Recent transactions */}
          {recentTransactions.length > 0 && (
            <Card className="border-white/8 gradient-card-bg">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground uppercase tracking-wider">
                  Recent Usage
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 pb-4">
                {recentTransactions.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground truncate">
                      {ACTION_LABELS[tx.action]}
                    </span>
                    <span className="font-medium text-violet-400 shrink-0 ml-2">
                      -{tx.cost}cr
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
