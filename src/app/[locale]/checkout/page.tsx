import { notFound, redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { CheckoutForm } from '@/components/billing/CheckoutForm';
import { PayPalButton } from '@/components/billing/PayPalButton';
import { getUserId } from '@/lib/auth/session';
import { isPaidTier, type PaidTier } from '@/lib/billing/prices';
import { TIER_CONFIGS } from '@/types';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tier?: string }>;
};

export default async function CheckoutPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { tier: tierParam } = await searchParams;

  setRequestLocale(locale);

  const userId = await getUserId();
  if (!userId) {
    redirect(`/${locale}/sign-in?callbackUrl=/${locale}/checkout?tier=${tierParam ?? 'pro'}`);
  }

  if (!tierParam || !isPaidTier(tierParam)) {
    notFound();
  }

  const tier = tierParam as PaidTier;
  const tierConfig = TIER_CONFIGS[tier];

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-8">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold gradient-brand-text">
          Subscribe to {tierConfig.name}
        </h1>
        <p className="text-sm text-muted-foreground">
          ${tierConfig.priceUsd}/month · {tierConfig.monthlyCredits.toLocaleString()} credits
        </p>
      </div>
      <div className="rounded-xl border border-white/10 bg-card/50 p-4">
        <CheckoutForm tier={tier} locale={locale} />
      </div>

      <div className="relative">
        <div className="absolute inset-0 flex items-center" aria-hidden>
          <span className="w-full border-t border-white/10" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-background px-2 text-muted-foreground">Or pay with PayPal</span>
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-card/50 p-4">
        <PayPalButton tier={tier} />
      </div>
    </div>
  );
}
