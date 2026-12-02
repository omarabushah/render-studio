import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';
import { FloorPlanPage } from '@/features/floor-plan/FloorPlanPage';

export const metadata: Metadata = { title: 'Floor Plan Assistant' };

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/floor-plan`);

  return <FloorPlanPage />;
}
