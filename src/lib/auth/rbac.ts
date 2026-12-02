import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth/auth-options';
import { prisma } from '@/lib/db';

export const APP_ROLES = ['user', 'support', 'admin'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export async function getUserRole(userId: string): Promise<AppRole> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  const role = user?.role ?? 'user';
  return APP_ROLES.includes(role as AppRole) ? (role as AppRole) : 'user';
}

export async function requireRole(
  ...allowed: AppRole[]
): Promise<{ userId: string; role: AppRole }> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  if (!userId) {
    throw new AuthorizationError('UNAUTHORIZED');
  }

  const role = await getUserRole(userId);
  if (!allowed.includes(role)) {
    throw new AuthorizationError('FORBIDDEN');
  }

  return { userId, role };
}
