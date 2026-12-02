/**
 * NextAuth v4 reads NEXTAUTH_SECRET (middleware + JWT).
 * Auth.js / this app also accept AUTH_SECRET. Keep aliases in sync at runtime.
 */
export function syncAuthEnvAliases(): void {
  const authSecret = process.env.AUTH_SECRET?.trim();
  const nextAuthSecret = process.env.NEXTAUTH_SECRET?.trim();

  if (authSecret && !nextAuthSecret) {
    process.env.NEXTAUTH_SECRET = authSecret;
  } else if (nextAuthSecret && !authSecret) {
    process.env.AUTH_SECRET = nextAuthSecret;
  }
}

export function getAuthSecret(): string | undefined {
  syncAuthEnvAliases();
  const secret =
    process.env.AUTH_SECRET?.trim() ?? process.env.NEXTAUTH_SECRET?.trim();
  return secret && secret.length > 0 ? secret : undefined;
}

export function getNextAuthUrl(): string | undefined {
  const url =
    process.env.NEXTAUTH_URL?.trim() ?? process.env.AUTH_URL?.trim();
  return url && url.length > 0 ? url : undefined;
}
