import fs from 'fs/promises';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), '.data', 'billing');
const LOCK_FILE = path.join(DATA_DIR, '.billing.lock');

const MAX_ATTEMPTS = 100;
const RETRY_MS = 25;

async function ensureDataDir(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

/**
 * Exclusive cross-process lock for billing JSON mutations.
 * Uses atomic O_EXCL file creation (safe on a single filesystem).
 */
export async function withBillingLock<T>(fn: () => Promise<T>): Promise<T> {
  await ensureDataDir();

  let lockHandle: fs.FileHandle | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      lockHandle = await fs.open(LOCK_FILE, 'wx');
      break;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'EEXIST') {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }

  if (!lockHandle) {
    throw new Error('Billing store lock timeout');
  }

  try {
    return await fn();
  } finally {
    await lockHandle.close();
    await fs.unlink(LOCK_FILE).catch(() => {});
  }
}
