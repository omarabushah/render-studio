'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  beginTranzilaCheckout,
  createHandshakeToken,
  type TranzilaPaymentFormField,
} from '@/app/actions/tranzila';
import type { PaidTier } from '@/lib/billing/prices';
import { Button } from '@/components/ui/button';

interface CheckoutFormProps {
  tier: PaidTier;
  locale: string;
}

export function CheckoutForm({ tier, locale }: CheckoutFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState<TranzilaPaymentFormField[]>([]);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [started, setStarted] = useState(false);

  const startPayment = useCallback(async () => {
    setLoading(true);
    setError(null);

    const session = await beginTranzilaCheckout(tier, locale);
    if (session.error || !session.formFields || !session.paymentUrl) {
      setError(session.error ?? 'Could not start checkout');
      setLoading(false);
      return;
    }

    const handshake = await createHandshakeToken(session.transactionId);
    if (handshake.error || !handshake.thtk) {
      setError(handshake.error ?? 'Could not obtain secure payment token');
      setLoading(false);
      return;
    }

    const hostedFields: TranzilaPaymentFormField[] = [
      { name: 'thtk', value: handshake.thtk },
      ...session.formFields,
    ];

    setPaymentUrl(session.paymentUrl);
    setFields(hostedFields);
    setStarted(true);
    setLoading(false);
  }, [tier, locale]);

  useEffect(() => {
    if (started && formRef.current) {
      formRef.current.submit();
    }
  }, [started, fields, paymentUrl]);

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (!started) {
    return (
      <div className="flex flex-col items-center gap-4 py-8">
        <p className="text-sm text-muted-foreground text-center max-w-md">
          You will be redirected to Tranzila&apos;s secure hosted payment page. Card details
          are entered only on Tranzila — never on this site.
        </p>
        <Button onClick={() => void startPayment()} disabled={loading} className="min-w-48">
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Securing checkout…
            </>
          ) : (
            'Continue to Tranzila'
          )}
        </Button>
      </div>
    );
  }

  if (!paymentUrl) {
    return null;
  }

  return (
    <div className="flex flex-col items-center gap-3 py-12">
      <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
      <p className="text-sm text-muted-foreground">Redirecting to Tranzila…</p>
      <form ref={formRef} action={paymentUrl} method="POST" className="hidden">
        {fields.map((field) => (
          <input key={field.name} type="hidden" name={field.name} value={field.value} />
        ))}
      </form>
    </div>
  );
}
