import { getTranzilaPassword, getTranzilaTerminal } from './config';

const HANDSHAKE_URL = 'https://api.tranzila.com/v1/handshake/create';

function parseHandshakeToken(raw: string): string {
  const data = raw.trim();
  const prefix = 'thtk=';
  if (data.startsWith(prefix)) {
    return data.slice(prefix.length);
  }
  if (!data) {
    throw new Error('Tranzila handshake returned an empty token');
  }
  return data;
}

/**
 * Requests a secure thtk token from Tranzila (server-only).
 * Credentials are read from TRANZILA_TERMINAL_NAME and TRANZILA_TERMINAL_PASSWORD.
 */
export async function requestTranzilaHandshakeToken(sum: number): Promise<string> {
  if (!Number.isFinite(sum) || sum <= 0) {
    throw new Error('Invalid handshake amount');
  }

  const supplier = getTranzilaTerminal();
  const TranzilaPW = getTranzilaPassword();

  const body = new URLSearchParams({
    supplier,
    sum: String(sum),
    TranzilaPW,
  });

  const response = await fetch(HANDSHAKE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error(`Tranzila handshake failed (${response.status})`);
  }

  return parseHandshakeToken(await response.text());
}
