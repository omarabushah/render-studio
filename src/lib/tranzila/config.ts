export function getTranzilaTerminal(): string {
  const terminal = process.env.TRANZILA_TERMINAL_NAME;
  if (!terminal) {
    throw new Error('TRANZILA_TERMINAL_NAME is not configured');
  }
  return terminal;
}

export function getTranzilaPassword(): string {
  const password = process.env.TRANZILA_TERMINAL_PASSWORD;
  if (!password) {
    throw new Error('TRANZILA_TERMINAL_PASSWORD is not configured');
  }
  return password;
}

export function getTranzilaApiPublicKey(): string {
  const key = process.env.TRANZILA_API_PUBLIC_KEY;
  if (!key) {
    throw new Error('TRANZILA_API_PUBLIC_KEY is not configured');
  }
  return key;
}

export function getTranzilaApiPrivateKey(): string {
  const key = process.env.TRANZILA_API_PRIVATE_KEY;
  if (!key) {
    throw new Error('TRANZILA_API_PRIVATE_KEY is not configured');
  }
  return key;
}

/** Tranzila currency code: 1 = ILS, 2 = USD */
export function getTranzilaCurrencyCode(): string {
  return process.env.TRANZILA_CURRENCY ?? '2';
}

export function getTranzilaPaymentHost(): string {
  return process.env.TRANZILA_PAYMENT_HOST ?? 'directng.tranzila.com';
}

export function getTranzilaPaymentPageUrl(): string {
  const terminal = getTranzilaTerminal();
  const host = getTranzilaPaymentHost();
  return `https://${host}/${terminal}/iframenew.php`;
}

/** Total recurring charges (use a high number for ongoing subscriptions). */
export function getTranzilaRecurPayments(): number {
  const raw = process.env.TRANZILA_RECUR_PAYMENTS;
  if (!raw) return 9999;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 9999;
}
