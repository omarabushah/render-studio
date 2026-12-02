'use client';

import { useState } from 'react';
import { signIn, signOut, useSession } from 'next-auth/react';
import { Link, usePathname } from '@/i18n/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  LayoutDashboard,
  LayoutPanelTop,
  Lightbulb,
  ImagePlay,
  FolderOpen,
  Menu,
  X,
  ChevronDown,
  LogOut,
  Settings,
  CreditCard,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/shared/LocaleSwitcher';
import { CreditPill } from '@/components/layout/CreditPill';
import { useCredits } from '@/context';
import { TIER_CONFIGS } from '@/types';
import type { SubscriptionTier } from '@/types';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  {
    href: '/render-studio',
    labelKey: 'renderStudio',
    icon: ImagePlay,
    gradient: 'from-violet-500 to-pink-500',
  },
  {
    href: '/floor-plan',
    labelKey: 'floorPlan',
    icon: LayoutPanelTop,
    gradient: 'from-blue-500 to-cyan-500',
  },
  {
    href: '/concept-generator',
    labelKey: 'conceptGenerator',
    icon: Lightbulb,
    gradient: 'from-pink-500 to-rose-500',
  },
  {
    href: '/inspiration-hub',
    labelKey: 'inspirationHub',
    icon: Sparkles,
    gradient: 'from-amber-500 to-orange-500',
  },
  {
    href: '/my-projects',
    labelKey: 'myProjects',
    icon: FolderOpen,
    gradient: 'from-emerald-500 to-cyan-500',
  },
] as const;

export function Navbar() {
  const t = useTranslations('nav');
  const tTiers = useTranslations('tiers');
  const pathname = usePathname();
  const { data: session, status: authStatus } = useSession();
  const { tier } = useCredits();
  const tierConfig = TIER_CONFIGS[tier];
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full">
      {/* Glass backdrop + gradient accent line */}
      <div
        className="pointer-events-none absolute inset-0 border-b border-white/[0.08] backdrop-blur-xl backdrop-saturate-150"
        style={{
          background:
            'linear-gradient(180deg, oklch(0.10 0.03 270 / 85%) 0%, oklch(0.08 0.02 270 / 75%) 100%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-violet-500/50 to-transparent"
        aria-hidden
      />

      <div className="relative mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:h-16 sm:gap-4 sm:px-6">
        {/* Logo */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2.5 pe-2 sm:pe-4"
          onClick={() => setMobileOpen(false)}
        >
          <motion.div
            className="relative flex h-8 w-8 items-center justify-center rounded-lg gradient-brand glow-brand-sm sm:h-9 sm:w-9"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <LayoutDashboard className="h-4 w-4 text-white sm:h-[18px] sm:w-[18px]" />
          </motion.div>
          <span className="hidden text-sm font-bold tracking-tight gradient-brand-text sm:inline">
            RenderX AI
          </span>
        </Link>

        {/* Desktop nav */}
        <nav
          className="hidden flex-1 items-center gap-0.5 md:flex"
          aria-label="Main navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = pathname?.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href}>
                <motion.span
                  className={cn(
                    'relative flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                  whileHover={{ y: -1 }}
                  whileTap={{ y: 0 }}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {t(item.labelKey)}
                  {isActive && (
                    <motion.span
                      className={cn(
                        'absolute inset-0 -z-10 rounded-lg opacity-20 bg-gradient-to-r',
                        item.gradient,
                      )}
                      layoutId="nav-active-bg"
                      transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                    />
                  )}
                </motion.span>
              </Link>
            );
          })}
        </nav>

        {/* Actions — ms-auto pushes to inline-end in both LTR and RTL */}
        <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
          <CreditPill />
          <LocaleSwitcher />

          {authStatus === 'unauthenticated' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={() => void signIn(undefined, { callbackUrl: pathname ?? '/' })}
            >
              Sign in
            </Button>
          ) : null}

          {/* User menu — hidden on smallest screens to save space */}
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                'hidden items-center gap-2 rounded-full border border-white/[0.08]',
                'bg-white/[0.04] py-1 ps-1 pe-2 outline-none transition-colors',
                'hover:bg-white/[0.08] sm:flex',
              )}
            >
              <Avatar className="h-7 w-7">
                <AvatarFallback className="text-xs gradient-brand font-bold text-white">
                  RX
                </AvatarFallback>
              </Avatar>
              <Badge
                variant="outline"
                className={cn(
                  'border-0 bg-gradient-to-r px-1.5 py-0 text-[10px] text-white',
                  tierConfig.color,
                )}
              >
                {tTiers(tier as SubscriptionTier)}
              </Badge>
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="glass w-52 border-white/10"
            >
              <div className="px-3 py-2">
                <p className="text-sm font-medium">My Account</p>
                <p className="text-xs text-muted-foreground truncate">
                  {session?.user?.email ?? 'Signed in'}
                </p>
              </div>
              <DropdownMenuSeparator className="bg-white/8" />
              <DropdownMenuItem className="cursor-pointer gap-2">
                <Settings className="h-4 w-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem className="cursor-pointer gap-2 p-0">
                <Link
                  href="/account"
                  className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5"
                >
                  <CreditCard className="h-4 w-4" />
                  Account & Billing
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-white/8" />
              <DropdownMenuItem
                className="cursor-pointer gap-2 text-destructive focus:text-destructive"
                onClick={() => void signOut({ callbackUrl: '/' })}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Mobile menu toggle */}
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-foreground transition-colors hover:bg-white/[0.08] md:hidden"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile nav panel */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeInOut' }}
            className="relative overflow-hidden border-t border-white/[0.06] md:hidden"
          >
            <nav
              className="flex flex-col gap-0.5 px-4 py-3 sm:px-6"
              aria-label="Mobile navigation"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'text-foreground'
                        : 'text-muted-foreground hover:bg-white/[0.05] hover:text-foreground',
                    )}
                  >
                    {isActive && (
                      <span
                        className={cn(
                          'absolute inset-0 -z-10 rounded-lg opacity-20 bg-gradient-to-r',
                          item.gradient,
                        )}
                      />
                    )}
                    <item.icon className="h-4 w-4 shrink-0" />
                    {t(item.labelKey)}
                  </Link>
                );
              })}
              {/* Mobile-only account row */}
              <div className="mt-2 flex items-center gap-2 border-t border-white/[0.06] pt-3 sm:hidden">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs gradient-brand font-bold text-white">
                    RX
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">My Account</p>
                  <p className="text-xs text-muted-foreground">
                    {tTiers(tier as SubscriptionTier)} plan
                  </p>
                </div>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
