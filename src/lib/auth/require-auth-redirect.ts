import { redirect } from 'next/navigation';
import { getUserId } from '@/lib/auth/session';
import { buildSignInPath } from '@/lib/auth/protected-routes';

/**
 * Server Component guard — redirects unauthenticated users to sign-in.
 */
export async function requireAuthRedirect(
  locale: string,
  callbackPath: string,
): Promise<string> {
  const userId = await getUserId();
  if (!userId) {
    redirect(buildSignInPath(locale, callbackPath));
  }
  return userId;
}
