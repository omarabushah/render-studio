'use client';

import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function HeroSection() {
  const t = useTranslations('home');

  return (
    <motion.section
      className="relative flex flex-col items-center text-center pt-12 pb-4"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-30"
        style={{ background: 'var(--gradient-glow)' }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1, duration: 0.4 }}
      >
        <Badge
          variant="outline"
          className="mb-6 gap-1.5 border-violet-500/30 bg-violet-500/10 text-violet-300 px-3 py-1"
        >
          <Sparkles className="h-3 w-3" />
          {t('heroBadge')}
        </Badge>
      </motion.div>

      <motion.h1
        className="text-4xl md:text-6xl font-bold tracking-tight leading-tight max-w-3xl"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.5 }}
      >
        {t('heroTitleBefore')}{' '}
        <span className="gradient-brand-text">{t('heroTitleHighlight')}</span>
        <br />
        {t('heroTitleAfter')}
      </motion.h1>

      <motion.p
        className="mt-4 text-base md:text-lg text-muted-foreground max-w-xl leading-relaxed"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.5 }}
      >
        {t('heroSubtitle')}
      </motion.p>

      <motion.div
        className="mt-8 flex items-center gap-3"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.5 }}
      >
        <Link
          href="/render-studio"
          className="inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white gradient-brand glow-brand-sm hover:opacity-90 transition-opacity"
        >
          {t('heroCtaRender')} <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/inspiration-hub"
          className="inline-flex items-center rounded-lg px-5 py-2.5 text-sm font-medium border border-white/15 bg-white/5 hover:bg-white/10 transition-colors"
        >
          {t('heroCtaGallery')}
        </Link>
      </motion.div>
    </motion.section>
  );
}
