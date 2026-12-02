'use client';

import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SignInForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') ?? '/';
  const [loading, setLoading] = useState<string | null>(null);
  const [devEmail, setDevEmail] = useState('');
  const [devPassword, setDevPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const hasDevAuth = process.env.NODE_ENV === 'development';

  async function handleOAuth(provider: 'google' | 'github') {
    setLoading(provider);
    setError(null);
    await signIn(provider, { callbackUrl });
  }

  async function handleDevSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading('credentials');
    setError(null);
    const result = await signIn('credentials', {
      email: devEmail,
      password: devPassword,
      callbackUrl,
      redirect: true,
    });
    if (result?.error) {
      setError('Invalid email or password');
      setLoading(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-bold">Sign in to RenderX</h1>
        <p className="text-sm text-muted-foreground">
          Secure access to renders, billing, and your subscription.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={Boolean(loading)}
          onClick={() => void handleOAuth('google')}
        >
          {loading === 'google' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Continue with Google
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={Boolean(loading)}
          onClick={() => void handleOAuth('github')}
        >
          {loading === 'github' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Continue with GitHub
        </Button>
      </div>

      {hasDevAuth ? (
        <form onSubmit={handleDevSignIn} className="space-y-3 border-t border-white/10 pt-6">
          <p className="text-xs text-muted-foreground text-center">Development sign-in</p>
          <input
            type="email"
            placeholder="Email"
            value={devEmail}
            onChange={(e) => setDevEmail(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"
            required
          />
          <input
            type="password"
            placeholder="Password"
            value={devPassword}
            onChange={(e) => setDevPassword(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm"
            required
          />
          <Button type="submit" className="w-full" disabled={Boolean(loading)}>
            {loading === 'credentials' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Dev sign in
          </Button>
        </form>
      ) : null}

      {error ? <p className="text-sm text-destructive text-center">{error}</p> : null}
    </div>
  );
}
