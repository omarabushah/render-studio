'use client';

import { getProviders, signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

type OAuthProviderId = 'google' | 'github';

const OAUTH_PROVIDERS: { id: OAuthProviderId; label: string }[] = [
  { id: 'google', label: 'Continue with Google' },
  { id: 'github', label: 'Continue with GitHub' },
];

/** Human-readable text for NextAuth v4 `?error=` codes. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked:
    'An account with this email already exists but is linked to a different sign-in method. Sign in the way you did originally.',
  OAuthSignin: 'Could not start sign-in with the provider. Please try again.',
  OAuthCallback: 'The provider rejected the sign-in response. Please try again.',
  OAuthCreateAccount: 'We could not create your account. Please try again.',
  Callback: 'Something went wrong while completing sign-in. Please try again.',
  AccessDenied: 'Access was denied. You may have cancelled the sign-in.',
  Configuration: 'Sign-in is misconfigured on the server. Please contact support.',
  SessionRequired: 'Please sign in to continue.',
  CredentialsSignin: 'Invalid email or password.',
};

function describeAuthError(code: string): string {
  return AUTH_ERROR_MESSAGES[code] ?? `Sign-in failed (${code}). Please try again.`;
}

export function SignInForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') ?? '/';
  const errorParam = searchParams.get('error');
  const [loading, setLoading] = useState<string | null>(null);
  const [devEmail, setDevEmail] = useState('');
  const [devPassword, setDevPassword] = useState('');
  const [error, setError] = useState<string | null>(
    errorParam ? describeAuthError(errorParam) : null,
  );
  /** Provider ids configured on the server; null while loading. */
  const [configured, setConfigured] = useState<Set<string> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getProviders()
      .then((providers) => {
        if (!cancelled) setConfigured(new Set(Object.keys(providers ?? {})));
      })
      .catch(() => {
        if (!cancelled) setConfigured(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visibleProviders = OAUTH_PROVIDERS.filter((p) => configured?.has(p.id));

  const hasDevAuth = process.env.NODE_ENV === 'development';

  async function handleOAuth(provider: OAuthProviderId) {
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

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {configured === null ? (
          <div className="flex justify-center py-2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : visibleProviders.length === 0 && !hasDevAuth ? (
          <p className="text-center text-sm text-muted-foreground">
            No sign-in methods are configured.
          </p>
        ) : (
          visibleProviders.map((p) => (
            <Button
              key={p.id}
              type="button"
              variant="outline"
              className="w-full"
              disabled={Boolean(loading)}
              onClick={() => void handleOAuth(p.id)}
            >
              {loading === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {p.label}
            </Button>
          ))
        )}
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
    </div>
  );
}
