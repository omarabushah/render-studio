const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Tranzila STO / terminal ids must not be user UUIDs, myid checkout ids, or empty.
 */
export function isValidStoTerminalId(
  value: string | null | undefined,
): value is string {
  if (!value) {
    return false;
  }

  const id = value.trim();
  if (id.length < 3 || id.length > 64) {
    return false;
  }

  if (UUID_RE.test(id)) {
    return false;
  }

  if (id.startsWith('test-txn-') || id.startsWith('seed-')) {
    return false;
  }

  return /^[A-Za-z0-9_-]+$/.test(id);
}
