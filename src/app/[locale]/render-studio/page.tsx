import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';
import { RenderStudioPage } from '@/features/render-studio/RenderStudioPage';

export const metadata: Metadata = { title: 'Render Studio' };

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/render-studio`);

  return <RenderStudioPage />;
}
