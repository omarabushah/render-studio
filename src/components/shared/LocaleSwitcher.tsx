'use client';

import { Globe } from 'lucide-react';
import { useLocale } from 'next-intl';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import type { SupportedLocale } from '@/types';
import { cn } from '@/lib/utils';

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English',
  ar: 'العربية',
  he: 'עברית',
  ru: 'Русский',
};

const LOCALE_FLAGS: Record<SupportedLocale, string> = {
  en: '🇺🇸',
  ar: '🇸🇦',
  he: '🇮🇱',
  ru: '🇷🇺',
};

export function LocaleSwitcher() {
  const locale = useLocale() as SupportedLocale;
  const router = useRouter();
  const pathname = usePathname();

  function switchLocale(nextLocale: SupportedLocale) {
    if (nextLocale === locale) return;
    router.replace(pathname, { locale: nextLocale });
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-2 py-1.5',
          'text-muted-foreground transition-colors outline-none',
          'hover:border-violet-500/30 hover:bg-white/[0.05] hover:text-foreground',
        )}
        aria-label="Change language"
      >
        <Globe className="h-4 w-4 shrink-0" />
        <span className="text-xs font-semibold uppercase">{locale}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass min-w-40 border-white/10">
        {routing.locales.map((loc) => (
          <DropdownMenuItem
            key={loc}
            onClick={() => switchLocale(loc as SupportedLocale)}
            className={cn('cursor-pointer gap-2', loc === locale && 'text-violet-400')}
          >
            <span>{LOCALE_FLAGS[loc as SupportedLocale]}</span>
            <span>{LOCALE_LABELS[loc as SupportedLocale]}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
