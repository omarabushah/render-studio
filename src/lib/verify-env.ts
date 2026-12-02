import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { getAuthSecret, getNextAuthUrl, syncAuthEnvAliases } from '@/lib/auth/auth-env';

/** Server-only secrets — must never use NEXT_PUBLIC_ prefix. */
const SERVER_ONLY_KEYS = [
  'DATABASE_URL',
  'AUTH_SECRET',
  'NEXTAUTH_SECRET',
  'NEXTAUTH_URL',
  'REPLICATE_API_TOKEN',
  'TRANZILA_TERMINAL_PASSWORD',
  'TRANZILA_WEBHOOK_SECRET',
] as const;

export interface EnvVarAuditRow {
  name: string;
  present: boolean;
  preview: string;
}

export function anonymizeDatabaseUrl(raw: string | undefined): string {
  if (!raw?.trim()) {
    return '(not set)';
  }
  try {
    const url = new URL(raw);
    const user = url.username ? '***' : '';
    const host = url.hostname || 'localhost';
    const port = url.port ? `:${url.port}` : '';
    const db = url.pathname.replace(/^\//, '') || 'database';
    return `${url.protocol}//${user}${user ? '@' : ''}${host}${port}/${db}`;
  } catch {
    return '(invalid DATABASE_URL format)';
  }
}

export function anonymizeSecret(raw: string | undefined): string {
  if (!raw?.trim()) {
    return '(not set)';
  }
  const value = raw.trim();
  if (value.length <= 8) {
    return `*** (${value.length} chars)`;
  }
  return `${value.slice(0, 4)}…${value.slice(-4)} (${value.length} chars)`;
}

export function anonymizeUrl(raw: string | undefined): string {
  if (!raw?.trim()) {
    return '(not set)';
  }
  try {
    const url = new URL(raw.trim());
    return `${url.protocol}//${url.host}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return '(invalid URL format)';
  }
}

/**
 * Loads `.env.local` into `process.env` when running outside Next.js (CLI scripts).
 * Next.js dev/build already injects `.env.local` automatically.
 */
export function loadEnvLocalIfPresent(): { loaded: boolean; path: string } {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    return { loaded: false, path: envPath };
  }

  const content = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === '') {
      process.env[key] = value;
    }
  }

  return { loaded: true, path: envPath };
}

/** Reads `process.env` directly — same source Next.js uses at runtime. */
export function auditRuntimeEnv(): EnvVarAuditRow[] {
  syncAuthEnvAliases();

  const databaseUrl = process.env.DATABASE_URL;
  const nextAuthSecret =
    process.env.NEXTAUTH_SECRET?.trim() ?? process.env.AUTH_SECRET?.trim();
  const nextAuthUrl = getNextAuthUrl();

  return [
    {
      name: 'DATABASE_URL',
      present: Boolean(databaseUrl?.trim()),
      preview: anonymizeDatabaseUrl(databaseUrl),
    },
    {
      name: 'NEXTAUTH_SECRET',
      present: Boolean(nextAuthSecret),
      preview: anonymizeSecret(nextAuthSecret),
    },
    {
      name: 'NEXTAUTH_URL',
      present: Boolean(nextAuthUrl),
      preview: anonymizeUrl(nextAuthUrl),
    },
  ];
}

export function logRuntimeEnvAudit(): void {
  const envFile = loadEnvLocalIfPresent();
  syncAuthEnvAliases();

  console.log('[verify-env] Runtime environment audit (anonymized)');
  console.log(`  cwd: ${process.cwd()}`);
  console.log(
    `  .env.local: ${envFile.loaded ? `loaded from ${envFile.path}` : `not found at ${envFile.path}`}`,
  );
  console.log(`  NODE_ENV: ${process.env.NODE_ENV ?? '(unset)'}`);
  console.log('');

  for (const row of auditRuntimeEnv()) {
    const icon = row.present ? '✓' : '✗';
    console.log(`  ${icon} ${row.name}: ${row.preview}`);
  }

  console.log('');
  console.log('[verify-env] Client bundle exposure (NEXT_PUBLIC_* only):');
  const publicKeys = Object.keys(process.env).filter((key) => key.startsWith('NEXT_PUBLIC_'));
  if (publicKeys.length === 0) {
    console.log('  (no NEXT_PUBLIC_* variables in process.env)');
  } else {
    for (const key of publicKeys.sort()) {
      console.log(`  • ${key}=${process.env[key]}`);
    }
  }

  const leakedServerKeys = SERVER_ONLY_KEYS.filter(
    (key) => key.startsWith('NEXT_PUBLIC_'),
  );
  if (leakedServerKeys.length > 0) {
    console.warn('  WARNING: server secrets exposed with NEXT_PUBLIC_ prefix:', leakedServerKeys);
  } else {
    console.log('  ✓ No server-only keys use NEXT_PUBLIC_ prefix');
  }
}

export interface VerifyEnvironmentResult {
  ok: boolean;
  rows: EnvVarAuditRow[];
  databaseConnectivity?: { ok: boolean; detail: string };
}

export async function verifyEnvironment(options?: {
  testDatabase?: boolean;
  loadEnvLocal?: boolean;
}): Promise<VerifyEnvironmentResult> {
  if (options?.loadEnvLocal !== false) {
    loadEnvLocalIfPresent();
  }
  syncAuthEnvAliases();

  const rows = auditRuntimeEnv();
  const ok = rows.every((row) => row.present);

  let databaseConnectivity: VerifyEnvironmentResult['databaseConnectivity'];
  if (options?.testDatabase && process.env.DATABASE_URL?.trim()) {
    const client = new PrismaClient();
    try {
      await client.$queryRaw`SELECT 1`;
      const users = await client.user.count();
      databaseConnectivity = {
        ok: true,
        detail: `Connected (${users} user row(s))`,
      };
    } catch (err) {
      databaseConnectivity = {
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      };
    } finally {
      await client.$disconnect();
    }
  }

  const allOk = ok && (databaseConnectivity ? databaseConnectivity.ok : true);
  return { ok: allOk, rows, databaseConnectivity };
}

export async function runEnvVerification(): Promise<number> {
  logRuntimeEnvAudit();

  const result = await verifyEnvironment({ testDatabase: true, loadEnvLocal: true });

  if (result.databaseConnectivity) {
    const icon = result.databaseConnectivity.ok ? '✓' : '✗';
    console.log(
      `  ${icon} PostgreSQL connectivity: ${result.databaseConnectivity.detail}`,
    );
    console.log('');
  }

  if (result.ok) {
    console.log('All required checks passed.');
    return 0;
  }

  console.log(
    'One or more checks failed. Ensure `.env.local` exists at the project root, then run:',
  );
  console.log('  npm run verify:env');
  console.log('  npm run dev:clean');
  return 1;
}
