import { getTranzilaTerminal } from './config';

/** Tranzila success response code */
export const TRANZILA_SUCCESS_RESPONSE = '000';

export type TranzilaNotifyPayload = Record<string, string>;

export function parseTranzilaNotifyRaw(
  raw: string,
  contentType = 'application/x-www-form-urlencoded',
): TranzilaNotifyPayload {
  if (!raw) {
    return {};
  }

  if (contentType.includes('application/json')) {
    try {
      const json = JSON.parse(raw) as Record<string, unknown>;
      return stringifyPayload(json);
    } catch {
      return {};
    }
  }

  const params = new URLSearchParams(raw);
  const result: TranzilaNotifyPayload = {};
  params.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

export async function parseTranzilaNotifyBody(request: Request): Promise<TranzilaNotifyPayload> {
  const contentType = request.headers.get('content-type') ?? '';
  const raw = await request.text();
  return parseTranzilaNotifyRaw(raw, contentType);
}

function stringifyPayload(obj: Record<string, unknown>): TranzilaNotifyPayload {
  const result: TranzilaNotifyPayload = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue;
    result[key] = String(value);
  }
  return result;
}

export function isTranzilaPaymentSuccessful(payload: TranzilaNotifyPayload): boolean {
  const response = payload.Response ?? payload.response ?? '';
  return response === TRANZILA_SUCCESS_RESPONSE;
}

export function verifyTranzilaNotifySupplier(payload: TranzilaNotifyPayload): boolean {
  const expected = getTranzilaTerminal();
  const supplier = payload.supplier ?? payload.Supplier ?? '';
  return supplier === expected;
}

/** Primary idempotency key — one grant per checkout transaction (myid). */
export function getTranzilaMyidEventId(payload: TranzilaNotifyPayload): string | null {
  const myid = payload.myid ?? payload.MyId ?? '';
  return myid.trim() !== '' ? `myid:${myid.trim()}` : null;
}

/** Fallback idempotency for renewals without myid */
export function getTranzilaEventId(payload: TranzilaNotifyPayload): string {
  const myidKey = getTranzilaMyidEventId(payload);
  if (myidKey) return myidKey;

  const index = payload.index ?? payload.Index ?? '';
  const confirmation = payload.ConfirmationCode ?? payload.confirmationcode ?? '';
  const recur = payload.recur_transaction ?? '';
  return `tranzila:${recur}:${index}:${confirmation}`;
}

export function getNotifyTransactionId(payload: TranzilaNotifyPayload): string | null {
  return payload.myid ?? payload.MyId ?? null;
}

export function getNotifyAmount(payload: TranzilaNotifyPayload): number | null {
  const sum = payload.sum ?? payload.Sum;
  if (!sum) return null;
  const parsed = Number.parseFloat(sum);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getNotifyRecurSum(payload: TranzilaNotifyPayload): number | null {
  const recurSum = payload.recur_sum ?? payload.RecurSum;
  if (!recurSum) return getNotifyAmount(payload);
  const parsed = Number.parseFloat(recurSum);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Tranzila STO / subscription terminal id (never userId / benid).
 */
export function getTranzilaStoTerminalId(payload: TranzilaNotifyPayload): string | null {
  const candidates = [
    payload.terminal_id,
    payload.terminalId,
    payload.sto_id,
    payload.stoId,
  ];
  for (const value of candidates) {
    if (value && value.trim() !== '') {
      return value.trim();
    }
  }
  return null;
}

/** @deprecated Use getTranzilaStoTerminalId — benid is not a terminal id */
export function getTranzilaSubscriptionTerminalId(
  payload: TranzilaNotifyPayload,
): string | null {
  return getTranzilaStoTerminalId(payload);
}

export function getNotifyHandshakeToken(payload: TranzilaNotifyPayload): string | null {
  const thtk = payload.thtk ?? payload.Thtk ?? payload.THTK ?? '';
  return thtk.trim() !== '' ? thtk.trim() : null;
}

/** Merchant reference for subscription owner (we send userId as benid). */
export function getNotifySubscriptionUserId(payload: TranzilaNotifyPayload): string | null {
  const benid = payload.benid ?? payload.BenId ?? '';
  if (benid && benid.trim() !== '') {
    return benid.trim();
  }
  return null;
}

export function hasRecurringTransactionType(payload: TranzilaNotifyPayload): boolean {
  const recur = payload.recur_transaction ?? '';
  return recur === '4' || recur === '4_approved';
}

/**
 * Tranzila signals a recurring charge (renewal) when u71=1 and/or tranmode is A{index}
 * while recur_transaction is set.
 */
export function isTranzilaSubscriptionRenewal(payload: TranzilaNotifyPayload): boolean {
  if (!isTranzilaPaymentSuccessful(payload)) return false;
  if (!hasRecurringTransactionType(payload)) return false;

  if (payload.u71 === '1') return true;

  const tranmode = payload.tranmode ?? '';
  const oTranmode = payload.o_tranmode ?? '';
  if (/^A\d+/.test(tranmode) && oTranmode === 'AK') return true;

  return false;
}
