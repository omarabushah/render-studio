import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';
import { ConceptGeneratorPage } from '@/features/concept-generator/ConceptGeneratorPage';

export const metadata: Metadata = { title: 'Concept Generator' };

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/concept-generator`);

  return <ConceptGeneratorPage />;
}
