import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';
import { InspirationHubPage } from '@/features/inspiration-hub/InspirationHubPage';

export const metadata: Metadata = { title: 'Inspiration Hub' };

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/inspiration-hub`);

  return <InspirationHubPage />;
}
