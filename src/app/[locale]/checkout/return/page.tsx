import { redirect } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { getUserId } from '@/lib/auth/session';
import { CheckoutReturnClient } from './CheckoutReturnClient';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ txn_id?: string; failed?: string }>;
};

export default async function CheckoutReturnPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { txn_id: transactionId, failed } = await searchParams;

  setRequestLocale(locale);

  const userId = await getUserId();
  if (!userId) {
    redirect(`/${locale}/sign-in?callbackUrl=/${locale}/checkout/return`);
  }

  return (
    <CheckoutReturnClient
      transactionId={transactionId ?? null}
      failed={failed === '1'}
    />
  );
}
