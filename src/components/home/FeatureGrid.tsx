'use client';

import { motion, type Variants } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ImagePlay, LayoutPanelTop, Lightbulb, Sparkles, ArrowUpRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useCredits } from '@/context';
import { CREDIT_COSTS, type CreditAction } from '@/types';
import { cn } from '@/lib/utils';

const FEATURES = [
  {
    href: '/render-studio',
    featureKey: 'renderStudio',
    icon: ImagePlay,
    gradient: 'from-violet-500 to-pink-500',
    creditAction: 'render_standard' as const,
    badgeKey: 'badgePopular' as const,
  },
  {
    href: '/floor-plan',
    featureKey: 'floorPlan',
    icon: LayoutPanelTop,
    gradient: 'from-blue-500 to-cyan-500',
    creditAction: 'floor_plan_generate' as const,
    badgeKey: null,
  },
  {
    href: '/concept-generator',
    featureKey: 'conceptGenerator',
    icon: Lightbulb,
    gradient: 'from-pink-500 to-rose-500',
    creditAction: 'concept_generate' as const,
    badgeKey: 'badgeNew' as const,
  },
  {
    href: '/inspiration-hub',
    featureKey: 'inspirationHub',
    icon: Sparkles,
    gradient: 'from-amber-500 to-orange-500',
    creditAction: 'inspiration_save' as const,
    badgeKey: null,
  },
] as const;

const containerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

export function FeatureGrid() {
  const t = useTranslations('features');
  const tHome = useTranslations('home');
  const { canAfford } = useCredits();

  return (
    <section>
      <div className="flex items-baseline justify-between mb-6">
        <h2 className="text-xl font-bold">{tHome('studioTitle')}</h2>
        <span className="text-xs text-muted-foreground">{tHome('studioCreditHint')}</span>
      </div>
      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {FEATURES.map((feature) => {
          const cost = CREDIT_COSTS[feature.creditAction as CreditAction];
          const affordable = canAfford(feature.creditAction);

          return (
            <motion.div key={feature.href} variants={cardVariants}>
              <Link href={feature.href}>
                <Card
                  className={cn(
                    'group relative overflow-hidden border-white/8 gradient-card-bg hover:border-white/15 transition-all duration-300 cursor-pointer h-full',
                    !affordable && 'opacity-60',
                  )}
                >
                  <div
                    className={cn(
                      'absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-300 bg-gradient-to-br',
                      feature.gradient,
                    )}
                  />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div
                        className={cn(
                          'flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br',
                          feature.gradient,
                        )}
                      >
                        <feature.icon className="h-5 w-5 text-white" />
                      </div>
                      {feature.badgeKey && (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-white/15 bg-white/5"
                        >
                          {tHome(feature.badgeKey)}
                        </Badge>
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold text-sm leading-tight">
                        {t(`${feature.featureKey}.title`)}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed line-clamp-2">
                        {t(`${feature.featureKey}.description`)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span
                        className={cn(
                          'text-xs font-medium',
                          affordable ? 'text-violet-400' : 'text-destructive',
                        )}
                      >
                        {cost} {tHome('creditsLabel')}
                      </span>
                      <ArrowUpRight
                        className={cn(
                          'h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors',
                        )}
                      />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
