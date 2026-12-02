'use client';

import { PayPalScriptProvider } from '@paypal/react-paypal-js';

const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID?.trim();

/**
 * Wraps the app with PayPal JS SDK. Only NEXT_PUBLIC_PAYPAL_CLIENT_ID is exposed —
 * PAYPAL_CLIENT_SECRET stays server-only in Server Actions.
 */
export function PayPalProvider({ children }: { children: React.ReactNode }) {
  if (!clientId) {
    return children;
  }

  return (
    <PayPalScriptProvider
      options={{
        clientId,
        currency: 'USD',
        intent: 'capture',
        components: 'buttons',
      }}
    >
      {children}
    </PayPalScriptProvider>
  );
}
