import { verifyHandshakeBinding } from './handshake-binding';
import {
  pendingHasHandshakeBinding,
  type PendingTransaction,
} from './pending-transactions';
import { getNotifyHandshakeToken, type TranzilaNotifyPayload } from '@/lib/tranzila/notify';

export function verifyPendingHandshakeForNotify(
  pending: PendingTransaction,
  payload: TranzilaNotifyPayload,
): { ok: true } | { ok: false; reason: string } {
  if (!pendingHasHandshakeBinding(pending)) {
    return { ok: false, reason: 'handshake_not_bound' };
  }

  const webhookThtk = getNotifyHandshakeToken(payload);
  if (!webhookThtk) {
    return { ok: false, reason: 'missing_webhook_thtk' };
  }

  const hash = pending.thtkBindingHash ?? '';
  if (!verifyHandshakeBinding(pending.id, webhookThtk, hash)) {
    return { ok: false, reason: 'handshake_binding_mismatch' };
  }

  return { ok: true };
}
