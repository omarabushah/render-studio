/**
 * Unit-tests the in-process rate limiter, then optionally hits the live API.
 *
 * Usage:
 *   npm run test:rate-limit              # limiter unit test only
 *   npm run test:rate-limit -- --live    # also hammer /api/billing/sync (dev server)
 */

import fs from 'fs';
import path from 'path';
import { checkRateLimit, resetRateLimitsForTests } from '../src/lib/security/rate-limit';
import { RATE_LIMITS } from '../src/lib/security/limits';

const BASE = process.env.APP_URL ?? 'http://localhost:3000';

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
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
    if (!process.env[key]) process.env[key] = value;
  }
}

async function runUnitTest(): Promise<void> {
  resetRateLimitsForTests();
  const cfg = { windowMs: 60_000, maxRequests: 3 };
  const key = 'unit-test-key';

  for (let i = 1; i <= 4; i++) {
    const r = await checkRateLimit(key, cfg);
    console.log(`  attempt ${i}: allowed=${r.allowed} remaining=${r.remaining}`);
    if (i <= 3 && !r.allowed) {
      throw new Error('Expected first 3 attempts to pass');
    }
    if (i === 4 && r.allowed) {
      throw new Error('Expected 4th attempt to be blocked');
    }
  }

  console.log('PASS: unit rate limiter blocks on 4th request (max=3)\n');
}

async function runLiveTest(): Promise<void> {
  const max = RATE_LIMITS.billingSync.maxRequests + 3;
  let saw429 = false;

  console.log(`Live: POST ${BASE}/api/billing/sync (need npm run dev)\n`);

  for (let i = 1; i <= max; i++) {
    const res = await fetch(`${BASE}/api/billing/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ transactionId: 'rate-limit-live-test' }),
    });
    const body = await res.json().catch(() => ({}));
    console.log(`  #${i} status=${res.status}`, body);

    if (res.status === 429) {
      saw429 = true;
      break;
    }
  }

  if (!saw429) {
    throw new Error(
      `Live rate limit not reached in ${max} requests — ensure dev server is running`,
    );
  }

  console.log('PASS: live API returned 429 RATE_LIMITED\n');
}

async function main(): Promise<void> {
  loadEnvLocal();
  await runUnitTest();

  if (process.argv.includes('--live')) {
    await runLiveTest();
  } else {
    console.log('Tip: run with --live to verify 429 from the running dev server.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
