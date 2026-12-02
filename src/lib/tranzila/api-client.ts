import { createHmac, randomBytes } from 'crypto';
import {
  getTranzilaApiPrivateKey,
  getTranzilaApiPublicKey,
  getTranzilaTerminal,
} from './config';

const PAYMENTS_API_BASE = 'https://api.tranzila.com';

export interface TranzilaApiResponse {
  error_code: number;
  message: string;
  [key: string]: unknown;
}

function buildAuthHeaders(): Record<string, string> {
  const time = Math.round(Date.now() / 1000);
  const nonce = randomBytes(40).toString('hex').slice(0, 80);
  const publicKey = getTranzilaApiPublicKey();
  const privateKey = getTranzilaApiPrivateKey();
  const accessToken = createHmac('sha256', publicKey)
    .update(`${privateKey}${time}${nonce}`)
    .digest('hex');

  return {
    'Content-Type': 'application/json',
    'X-tranzila-api-app-key': publicKey,
    'X-tranzila-api-request-time': String(time),
    'X-tranzila-api-nonce': nonce,
    'X-tranzila-api-access-token': accessToken,
  };
}

export async function tranzilaApiPost<T extends TranzilaApiResponse>(
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${PAYMENTS_API_BASE}${path}`, {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Tranzila API ${path} failed (${response.status})`);
  }

  return (await response.json()) as T;
}

/**
 * Deactivates a standing order (recurring subscription) in Tranzila.
 * @see https://docs.tranzila.com — POST /v1/sto/update
 */
export async function cancelTranzilaStandingOrder(
  terminalId: string | number,
): Promise<TranzilaApiResponse> {
  const stoId = typeof terminalId === 'string' ? Number.parseInt(terminalId, 10) : terminalId;
  if (!Number.isFinite(stoId)) {
    throw new Error('Invalid Tranzila subscription terminal_id');
  }

  return tranzilaApiPost<TranzilaApiResponse>('/v1/sto/update', {
    terminal_name: getTranzilaTerminal(),
    sto_id: stoId,
    sto_status: 'inactive',
  });
}
