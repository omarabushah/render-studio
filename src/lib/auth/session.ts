import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth/auth-options';

export class AuthenticationRequiredError extends Error {
  constructor() {
    super('UNAUTHORIZED');
    this.name = 'AuthenticationRequiredError';
  }
}

/**
 * Returns the authenticated user id from the JWT session (never from cookies/params).
 */
export async function getUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

export async function requireUserId(): Promise<string> {
  const userId = await getUserId();
  if (!userId) {
    throw new AuthenticationRequiredError();
  }
  return userId;
}

export async function getSession() {
  return getServerSession(authOptions);
}
