import { setRequestLocale } from 'next-intl/server';
import { LegacyAccountLink } from '@/components/auth/LegacyAccountLink';
import { requireAuthRedirect } from '@/lib/auth/require-auth-redirect';

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAuthRedirect(locale, `/${locale}/account`);

  return (
    <div className="mx-auto max-w-lg space-y-6 py-8">
      <div>
        <h1 className="text-2xl font-bold">Account</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage billing migration and account settings.
        </p>
      </div>
      <LegacyAccountLink />
    </div>
  );
}
