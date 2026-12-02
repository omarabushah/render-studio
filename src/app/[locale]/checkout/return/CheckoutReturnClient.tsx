'use client';

import { useEffect, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useCredits } from '@/context/CreditContext';

interface CheckoutReturnClientProps {
  transactionId: string | null;
  failed: boolean;
}

export function CheckoutReturnClient({ transactionId, failed }: CheckoutReturnClientProps) {
  const router = useRouter();
  const { syncBillingFromServer } = useCredits();
  const [message, setMessage] = useState(
    failed ? 'Payment was not completed.' : 'Confirming your subscription…',
  );

  useEffect(() => {
    if (failed) {
      const timer = setTimeout(() => router.replace('/'), 4000);
      return () => clearTimeout(timer);
    }

    let cancelled = false;

    async function finalize() {
      try {
        await syncBillingFromServer(transactionId ?? undefined);
        if (!cancelled) {
          setMessage('Subscription active! Redirecting…');
          router.replace('/');
        }
      } catch {
        if (!cancelled) {
          setMessage('Payment received. Refresh the page if credits do not appear.');
          setTimeout(() => router.replace('/'), 3000);
        }
      }
    }

    void finalize();
    return () => {
      cancelled = true;
    };
  }, [transactionId, failed, syncBillingFromServer, router]);

  return (
    <div className="mx-auto max-w-md py-16 text-center space-y-4">
      <p className="text-lg font-medium">{message}</p>
      {!failed && (
        <p className="text-sm text-muted-foreground">
          Your credits will sync automatically once Tranzila confirms payment.
        </p>
      )}
    </div>
  );
}
