/**
 * Simulates Tranzila notify POSTs to /api/webhook.
 *
 * Usage:
 *   npm run test:webhook                              # initial payment
 *   npm run test:webhook -- --mode renewal            # monthly renewal
 *   npm run test:webhook -- --mode race               # simultaneous duplicate myid
 *   npm run test:webhook -- --mode renewal-spoof      # forged benid-only renewal
 *   npm run test:webhook -- --mode initial --repeat 2 # sequential idempotency
 *   npm run test:webhook -- --tier pro --myid test-001
 *
 * Prerequisites: npm run dev on port 3000, env vars in .env.local
 */

import fs from 'fs';
import path from 'path';
import { getTierPaymentAmount, type PaidTier } from '../src/lib/billing/prices';

const WEBHOOK_URL = process.env.WEBHOOK_URL ?? 'http://localhost:3000/api/webhook';
const TEST_USER_ID = process.env.TEST_USER_ID ?? 'test-user-webhook-001';
const TEST_HANDSHAKE_THTK = process.env.TEST_HANDSHAKE_THTK ?? 'test-handshake-token-secure-001';
const TEST_TERMINAL_ID = process.env.TEST_TERMINAL_ID ?? '999888';

type TestMode = 'initial' | 'renewal' | 'race' | 'renewal-spoof';

function loadEnvLocal(): void {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) {
    console.warn('No .env.local found — set TRANZILA_TERMINAL_NAME in the environment.');
    return;
  }
  const lines = fs.readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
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
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function parseArgs(): { tier: PaidTier; myid: string; repeat: number; mode: TestMode } {
  const args = process.argv.slice(2);
  let tier: PaidTier = 'pro';
  let myid = `test-txn-${Date.now()}`;
  let repeat = 1;
  let mode: TestMode = 'initial';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--tier' && args[i + 1]) {
      tier = args[++i] as PaidTier;
    } else if (args[i] === '--myid' && args[i + 1]) {
      myid = args[++i];
    } else if (args[i] === '--repeat' && args[i + 1]) {
      repeat = Number.parseInt(args[++i], 10) || 1;
    } else if (args[i] === '--mode' && args[i + 1]) {
      mode = args[++i] as TestMode;
    } else if (args[i] === '--url' && args[i + 1]) {
      process.env.WEBHOOK_URL = args[++i];
    }
  }

  return { tier, myid, repeat, mode };
}

async function ensureTestAuthUser(): Promise<void> {
  const { prisma } = await import('../src/lib/db');
  await prisma.user.upsert({
    where: { id: TEST_USER_ID },
    create: {
      id: TEST_USER_ID,
      email: `${TEST_USER_ID}@test.renderx.local`,
      name: 'Webhook Test User',
      emailVerified: new Date(),
    },
    update: {},
  });
}

async function seedPendingTransaction(
  myid: string,
  tier: PaidTier,
  sum: number,
): Promise<void> {
  await ensureTestAuthUser();

  const { createPendingTransaction, getPendingTransaction, bindHandshakeToTransaction } =
    await import('../src/lib/billing/pending-transactions');

  const existing = await getPendingTransaction(myid);
  if (existing) {
    console.log(`Pending transaction already exists for myid=${myid}`);
    if (!existing.thtkBindingHash) {
      await bindHandshakeToTransaction(myid, TEST_USER_ID, TEST_HANDSHAKE_THTK);
    }
    return;
  }

  await createPendingTransaction({
    id: myid,
    userId: TEST_USER_ID,
    tier,
    sum,
    thtk: '',
    thtkBindingHash: null,
  });

  const bound = await bindHandshakeToTransaction(myid, TEST_USER_ID, TEST_HANDSHAKE_THTK);
  if (!bound) {
    throw new Error(`Failed to bind handshake for myid=${myid}`);
  }

  console.log(`Seeded pending transaction: myid=${myid}, tier=${tier}, sum=${sum}, handshake=bound`);
}

async function seedActiveSubscriber(tier: PaidTier, sum: number, terminalId: string): Promise<void> {
  await ensureTestAuthUser();

  const { grantTierToUser } = await import('../src/lib/billing/grant-tier');

  await grantTierToUser(TEST_USER_ID, tier, {
    paymentTransactionId: `seed-${Date.now()}`,
    tranzilaTerminalId: terminalId,
  });

  const { getBillingUser, upsertBillingUser } = await import('../src/lib/billing/store');
  const user = await getBillingUser(TEST_USER_ID);
  if (!user) throw new Error('Failed to seed subscriber');

  await upsertBillingUser({
    ...user,
    consumed: 87,
    creditsPoolLimit: user.creditsPoolLimit,
    tranzilaTerminalId: terminalId,
    autoRenew: true,
    subscriptionStatus: 'active',
  });

  console.log(
    `Seeded active subscriber: userId=${TEST_USER_ID}, tier=${tier}, consumed=87, terminalId=${terminalId}, sum=${sum}`,
  );
}

async function seedCancelledSubscriber(tier: PaidTier, terminalId: string): Promise<void> {
  const { grantTierToUser } = await import('../src/lib/billing/grant-tier');
  const { getBillingUser, upsertBillingUser } = await import('../src/lib/billing/store');

  await grantTierToUser(TEST_USER_ID, tier, {
    paymentTransactionId: `seed-cancel-${Date.now()}`,
    tranzilaTerminalId: terminalId,
  });

  const user = await getBillingUser(TEST_USER_ID);
  if (!user) throw new Error('Failed to seed cancelled subscriber');

  await upsertBillingUser({
    ...user,
    consumed: 42,
    subscriptionStatus: 'cancelled',
    autoRenew: false,
    tranzilaTerminalId: terminalId,
  });

  console.log(`Seeded cancelled subscriber: consumed=42, terminalId=${terminalId}`);
}

function buildInitialNotifyBody(
  supplier: string,
  myid: string,
  sum: number,
  terminalId: string,
  thtk: string,
): string {
  return new URLSearchParams({
    supplier,
    Response: '000',
    myid,
    thtk,
    sum: sum.toFixed(2),
    recur_sum: sum.toFixed(2),
    recur_transaction: '4_approved',
    currency: '2',
    tranmode: 'AK',
    ConfirmationCode: `TEST-INIT-${Date.now()}`,
    index: String(Math.floor(Math.random() * 1_000_000)),
    terminal_id: terminalId,
    contact: 'Webhook Test',
    email: 'test@example.com',
    benid: TEST_USER_ID,
  }).toString();
}

function buildRenewalNotifyBody(
  supplier: string,
  sum: number,
  terminalId: string,
): string {
  const index = String(Math.floor(Math.random() * 1_000_000));
  return new URLSearchParams({
    supplier,
    Response: '000',
    sum: sum.toFixed(2),
    recur_sum: sum.toFixed(2),
    recur_transaction: '4_approved',
    currency: '2',
    tranmode: `A${index}`,
    o_tranmode: 'AK',
    u71: '1',
    ConfirmationCode: `TEST-RENEW-${Date.now()}`,
    index,
    terminal_id: terminalId,
    contact: 'Renewal Test',
    email: 'test@example.com',
  }).toString();
}

/** Forged renewal: only benid (userId), no terminal_id — must be rejected */
function buildSpoofRenewalNotifyBody(supplier: string, sum: number): string {
  const index = String(Math.floor(Math.random() * 1_000_000));
  return new URLSearchParams({
    supplier,
    Response: '000',
    sum: sum.toFixed(2),
    recur_sum: sum.toFixed(2),
    recur_transaction: '4_approved',
    currency: '2',
    tranmode: `A${index}`,
    o_tranmode: 'AK',
    u71: '1',
    ConfirmationCode: `TEST-SPOOF-${Date.now()}`,
    index,
    benid: TEST_USER_ID,
    contact: 'Spoof Renewal',
    email: 'spoof@example.com',
  }).toString();
}

function webhookHeaders(): Record<string, string> {
  const secret = process.env.TRANZILA_WEBHOOK_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      'TRANZILA_WEBHOOK_SECRET is required (min 16 chars). Add it to .env.local',
    );
  }
  return {
    'Content-Type': 'application/x-www-form-urlencoded',
    'x-tranzila-webhook-secret': secret,
  };
}

type WebhookJson = Record<string, unknown>;

async function postWebhook(
  body: string,
  attempt: number,
  label: string,
  options?: { expectStatus?: number },
): Promise<WebhookJson> {
  const url = process.env.WEBHOOK_URL ?? WEBHOOK_URL;
  console.log(`\n--- ${label} attempt ${attempt} → POST ${url} ---`);

  const response = await fetch(url, {
    method: 'POST',
    headers: webhookHeaders(),
    body,
  });

  const text = await response.text();
  let json: WebhookJson = { raw: text };
  try {
    json = JSON.parse(text) as WebhookJson;
  } catch {
    /* raw */
  }

  console.log('Status:', response.status, response.statusText);
  console.log('Response:', json);

  const expected = options?.expectStatus ?? 200;
  if (response.status !== expected) {
    throw new Error(`Webhook returned ${response.status}, expected ${expected}`);
  }

  return json;
}

async function runInitialTest(
  supplier: string,
  tier: PaidTier,
  myid: string,
  sum: number,
  repeat: number,
): Promise<void> {
  await seedPendingTransaction(myid, tier, sum);
  const body = buildInitialNotifyBody(
    supplier,
    myid,
    sum,
    TEST_TERMINAL_ID,
    TEST_HANDSHAKE_THTK,
  );
  console.log('Mode: initial subscription');
  console.log('Request body:', body);

  for (let i = 1; i <= repeat; i++) {
    const json = await postWebhook(body, i, 'initial');
    if (i > 1 && json.duplicate !== true) {
      console.warn('WARN: expected duplicate:true on repeat');
    }
    if (i < repeat) await new Promise((r) => setTimeout(r, 500));
  }
}

async function runRaceTest(
  supplier: string,
  tier: PaidTier,
  myid: string,
  sum: number,
): Promise<void> {
  const { getPendingTransaction } = await import('../src/lib/billing/pending-transactions');

  await seedPendingTransaction(myid, tier, sum);
  const body = buildInitialNotifyBody(
    supplier,
    myid,
    sum,
    TEST_TERMINAL_ID,
    TEST_HANDSHAKE_THTK,
  );

  console.log('Mode: race (2 parallel webhooks, same myid)');
  console.log('myid:', myid);

  const [resA, resB] = await Promise.all([
    postWebhook(body, 1, 'race-A'),
    postWebhook(body, 2, 'race-B'),
  ]);

  const duplicates = [resA, resB].filter((r) => r.duplicate === true).length;
  const handled = [resA, resB].filter((r) => r.handled === true).length;

  console.log('\n--- Race results ---');
  console.log('duplicate responses:', duplicates);
  console.log('handled responses:', handled);

  if (duplicates !== 1 || handled !== 1) {
    throw new Error(
      `Race idempotency failed: expected exactly 1 duplicate and 1 handled, got duplicate=${duplicates} handled=${handled}`,
    );
  }

  const pending = await getPendingTransaction(myid);
  if (pending?.status !== 'completed') {
    throw new Error(`Pending transaction not completed after race (status=${pending?.status})`);
  }

  const eventsPath = path.join(process.cwd(), '.data', 'billing', 'processed-events.json');
  const eventsRaw = fs.existsSync(eventsPath) ? fs.readFileSync(eventsPath, 'utf8') : '[]';
  const events = JSON.parse(eventsRaw) as string[];
  const myidKey = `myid:${myid}`;
  const claimCount = events.filter((e) => e === myidKey).length;
  if (claimCount !== 1) {
    throw new Error(`Expected exactly one ${myidKey} in processed-events, found ${claimCount}`);
  }

  console.log('PASS: atomic claim — one winner, one duplicate, single pending completion');
}

async function runRenewalTest(supplier: string, tier: PaidTier, sum: number): Promise<void> {
  await seedActiveSubscriber(tier, sum, TEST_TERMINAL_ID);

  const body = buildRenewalNotifyBody(supplier, sum, TEST_TERMINAL_ID);
  console.log('Mode: subscription renewal');
  console.log('Request body:', body);

  await postWebhook(body, 1, 'renewal');

  const { getBillingUser } = await import('../src/lib/billing/store');
  const afterFirst = await getBillingUser(TEST_USER_ID);
  console.log('\nAfter renewal — consumed should be 0:', afterFirst?.consumed);

  const dup = await postWebhook(body, 2, 'renewal-duplicate');
  if (dup.duplicate !== true) {
    throw new Error('Expected duplicate:true on second renewal with same index');
  }

  const afterDup = await getBillingUser(TEST_USER_ID);
  console.log('After duplicate renewal — consumed should still be 0:', afterDup?.consumed);
}

async function runRenewalSpoofTest(supplier: string, tier: PaidTier, sum: number): Promise<void> {
  await seedActiveSubscriber(tier, sum, TEST_TERMINAL_ID);
  const body = buildSpoofRenewalNotifyBody(supplier, sum);

  console.log('Mode: renewal-spoof (benid only, no terminal_id)');

  const json = await postWebhook(body, 1, 'renewal-spoof', { expectStatus: 200 });
  if (json.handled === true) {
    throw new Error('Spoof renewal was incorrectly handled');
  }
  if (json.reason !== 'missing_terminal_id') {
    console.warn(`WARN: expected reason missing_terminal_id, got ${String(json.reason)}`);
  }

  const { getBillingUser } = await import('../src/lib/billing/store');
  const user = await getBillingUser(TEST_USER_ID);
  if (user?.consumed === 0) {
    throw new Error('Spoof renewal reset credits — security regression');
  }

  console.log('PASS: spoof renewal rejected, consumed unchanged:', user?.consumed);
}

async function runCancelledRenewalTest(supplier: string, tier: PaidTier, sum: number): Promise<void> {
  await seedCancelledSubscriber(tier, TEST_TERMINAL_ID);
  const body = buildRenewalNotifyBody(supplier, sum, TEST_TERMINAL_ID);

  console.log('Mode: renewal on cancelled subscription (must reject)');

  const json = await postWebhook(body, 1, 'renewal-cancelled');
  if (json.handled === true) {
    throw new Error('Cancelled subscription renewal was incorrectly handled');
  }

  const { getBillingUser } = await import('../src/lib/billing/store');
  const user = await getBillingUser(TEST_USER_ID);
  if (user?.consumed === 0) {
    throw new Error('Cancelled user credits were reset');
  }

  console.log('PASS: cancelled renewal rejected, consumed=', user?.consumed);
}

async function main(): Promise<void> {
  loadEnvLocal();

  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required. Run prisma migrate dev first.');
    process.exit(1);
  }

  const supplier = process.env.TRANZILA_TERMINAL_NAME;
  if (!supplier) {
    console.error('TRANZILA_TERMINAL_NAME is missing. Add it to .env.local');
    process.exit(1);
  }

  if (!process.env.TRANZILA_WEBHOOK_SECRET?.trim()) {
    console.error('TRANZILA_WEBHOOK_SECRET is missing. Add it to .env.local (min 16 chars)');
    process.exit(1);
  }

  const { tier, myid, repeat, mode } = parseArgs();
  if (tier !== 'starter' && tier !== 'pro' && tier !== 'agency') {
    console.error('Invalid --tier. Use starter | pro | agency');
    process.exit(1);
  }

  const sum = getTierPaymentAmount(tier);

  switch (mode) {
    case 'renewal':
      await runRenewalTest(supplier, tier, sum);
      break;
    case 'race':
      await runRaceTest(supplier, tier, myid, sum);
      break;
    case 'renewal-spoof':
      await runRenewalSpoofTest(supplier, tier, sum);
      await runCancelledRenewalTest(supplier, tier, sum);
      break;
    default:
      await runInitialTest(supplier, tier, myid, sum, repeat);
  }

  const { getBillingUser } = await import('../src/lib/billing/store');
  const user = await getBillingUser(TEST_USER_ID);
  console.log('\n--- Billing record after test ---');
  console.log(JSON.stringify(user, null, 2));

  if (mode === 'initial' && repeat >= 2) {
    console.log('\nExpect attempt 2: duplicate:true or event_already_claimed');
  }
  if (mode === 'renewal') {
    console.log('\nExpect: type subscription_renewal, consumed 0, subscriptionStatus active');
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    const { prisma } = await import('../src/lib/db');
    await prisma.$disconnect();
  });
