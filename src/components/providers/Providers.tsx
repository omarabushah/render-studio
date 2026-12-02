'use client';

/**
 * Global client providers — mounted once from root layout.tsx.
 * CreditProvider must wrap the entire app tree so useCredits() works
 * in any client component without prop drilling.
 */
import { SessionProvider } from 'next-auth/react';
import { CreditProvider } from '@/context/CreditContext';
import { PayPalProvider } from '@/components/providers/PayPalProvider';
import { TooltipProvider } from '@/components/ui/tooltip';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus>
      <PayPalProvider>
        <CreditProvider>
          <TooltipProvider delay={300}>{children}</TooltipProvider>
        </CreditProvider>
      </PayPalProvider>
    </SessionProvider>
  );
}
