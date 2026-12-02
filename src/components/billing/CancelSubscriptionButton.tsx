'use client';

import { useState, useTransition } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { cancelSubscription } from '@/app/actions/cancel-subscription';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface CancelSubscriptionButtonProps {
  /** Unix ms — end of paid access after cancel */
  currentPeriodEnd?: number | null;
  autoRenew?: boolean;
}

export function CancelSubscriptionButton({
  currentPeriodEnd,
  autoRenew = true,
}: CancelSubscriptionButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (autoRenew === false) {
    const endLabel = currentPeriodEnd
      ? new Date(currentPeriodEnd).toLocaleDateString()
      : 'the end of your billing period';
    return (
      <p className="text-xs text-muted-foreground">
        Subscription cancelled. Access continues until {endLabel}.
      </p>
    );
  }

  const handleCancel = () => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await cancelSubscription();
      if (result.success) {
        setMessage(result.message);
        setConfirming(false);
      } else {
        setError(result.error);
      }
    });
  };

  if (!confirming) {
    return (
      <Button
        variant="outline"
        size="sm"
        className="text-destructive border-destructive/40 hover:bg-destructive/10"
        onClick={() => setConfirming(true)}
      >
        Cancel subscription
      </Button>
    );
  }

  return (
    <Card className="border-destructive/30 bg-destructive/5">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm">
            <p className="font-medium">Cancel auto-renewal?</p>
            <p className="text-muted-foreground">
              You will keep your remaining credits until the end of your current billing period.
              No further monthly charges will be made.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="destructive"
            size="sm"
            disabled={pending}
            onClick={() => handleCancel()}
          >
            {pending ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                Cancelling…
              </>
            ) : (
              'Confirm cancel'
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              setConfirming(false);
              setError(null);
            }}
          >
            Keep subscription
          </Button>
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}
        {message && <p className="text-xs text-emerald-400">{message}</p>}
      </CardContent>
    </Card>
  );
}
