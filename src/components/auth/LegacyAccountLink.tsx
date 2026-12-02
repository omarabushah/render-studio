'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCredits } from '@/context';

export function LegacyAccountLink() {
  const { data: session, status } = useSession();
  const { syncBillingFromServer } = useCredits();
  const [legacyUserId, setLegacyUserId] = useState('');
  const [linkToken, setLinkToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (status !== 'authenticated') {
    return null;
  }

  async function handleLink(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const res = await fetch('/api/account/link-legacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          legacyUserId: legacyUserId.trim(),
          linkToken: linkToken.trim(),
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };

      if (!res.ok) {
        setError(data.error ?? 'Link failed');
        return;
      }

      setMessage(data.message ?? 'Linked successfully');
      await syncBillingFromServer();
    } catch {
      setError('Could not link legacy account');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleLink}
      className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-3"
    >
      <div>
        <p className="text-sm font-medium text-amber-200">Link pre-migration billing</p>
        <p className="text-xs text-muted-foreground mt-1">
          Use the legacy account ID and link token from the migration script output. Signed in
          as {session?.user?.email ?? 'unknown'}.
        </p>
      </div>
      <input
        type="text"
        value={legacyUserId}
        onChange={(e) => setLegacyUserId(e.target.value)}
        placeholder="Legacy account UUID"
        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-mono"
        required
      />
      <input
        type="text"
        value={linkToken}
        onChange={(e) => setLinkToken(e.target.value)}
        placeholder="Link token (64-char hex)"
        className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-mono"
        required
      />
      <Button type="submit" variant="outline" size="sm" disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Link legacy billing
      </Button>
      {message ? <p className="text-xs text-emerald-400">{message}</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </form>
  );
}
