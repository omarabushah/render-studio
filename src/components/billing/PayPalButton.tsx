'use client';

import { useState } from 'react';
import { PayPalButtons } from '@paypal/react-paypal-js';
import { Loader2 } from 'lucide-react';
import { useRouter } from '@/i18n/navigation';
import { capturePayPalOrder, createPayPalOrder } from '@/app/actions/paypal';
import { useCredits } from '@/context';
import type { PaidTier } from '@/lib/billing/prices';
import { TIER_CONFIGS } from '@/types';

interface PayPalButtonProps {
  tier: PaidTier;
}

export function PayPalButton({ tier }: PayPalButtonProps) {
  const router = useRouter();
  const { syncBillingFromServer } = useCredits();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim();
  if (!clientId) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="text-center">
        <p className="text-xs text-muted-foreground">
          Pay with PayPal · ${TIER_CONFIGS[tier].priceUsd}/month ·{' '}
          {TIER_CONFIGS[tier].monthlyCredits.toLocaleString()} credits
        </p>
      </div>

      {busy ? (
        <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Finalizing payment…
        </div>
      ) : (
        <PayPalButtons
          style={{ layout: 'vertical', shape: 'rect', label: 'paypal' }}
          disabled={Boolean(success)}
          createOrder={async () => {
            setError(null);
            setSuccess(null);
            const result = await createPayPalOrder(tier);
            if (result.error || !result.orderID) {
              const message = result.error ?? 'Could not create PayPal order';
              setError(message);
              throw new Error(message);
            }
            return result.orderID;
          }}
          onApprove={async (data) => {
            setBusy(true);
            setError(null);
            try {
              const orderID = data.orderID;
              if (!orderID) {
                setError('PayPal did not return an order ID');
                return;
              }

              const result = await capturePayPalOrder(orderID);
              if (!result.success) {
                setError(result.error);
                return;
              }

              setSuccess(result.message);
              await syncBillingFromServer();
              router.push(`/checkout/return?provider=paypal&tier=${tier}`);
            } catch {
              setError('Payment capture failed. Please contact support if you were charged.');
            } finally {
              setBusy(false);
            }
          }}
          onError={(err) => {
            console.error('[PayPalButton]', err);
            setError('PayPal checkout encountered an error. Please try again.');
            setBusy(false);
          }}
          onCancel={() => {
            setError('PayPal checkout was cancelled.');
          }}
        />
      )}

      {error ? <p className="text-sm text-destructive text-center">{error}</p> : null}
      {success ? <p className="text-sm text-emerald-400 text-center">{success}</p> : null}
    </div>
  );
}
