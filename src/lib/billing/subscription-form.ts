import { getTranzilaCurrencyCode, getTranzilaRecurPayments, getTranzilaTerminal } from '@/lib/tranzila/config';

export type TranzilaPaymentFormField = {
  name: string;
  value: string;
};

/**
 * Mandatory Tranzila iframe fields for monthly recurring subscriptions (4_approved).
 * @see https://docs.tranzila.com — recurring payments / iframenew.php
 */
export function buildSubscriptionFormFields(input: {
  recurSum: number;
  transactionId: string;
  userId: string;
  productDescription: string;
  notifyUrl: string;
  successUrl: string;
  failUrl: string;
}): TranzilaPaymentFormField[] {
  const sum = input.recurSum.toFixed(2);

  return [
    { name: 'recur_sum', value: sum },
    { name: 'recur_transaction', value: '4_approved' },
    { name: 'recur_payments', value: String(getTranzilaRecurPayments()) },
    { name: 'sum', value: sum },
    { name: 'currency', value: getTranzilaCurrencyCode() },
    { name: 'cred_type', value: '1' },
    { name: 'tranmode', value: 'AK' },
    { name: 'new_process', value: '1' },
    { name: 'supplier', value: getTranzilaTerminal() },
    { name: 'myid', value: input.transactionId },
    { name: 'benid', value: input.userId },
    { name: 'pdesc', value: input.productDescription },
    { name: 'notify_url_address', value: input.notifyUrl },
    { name: 'success_url_address', value: input.successUrl },
    { name: 'fail_url_address', value: input.failUrl },
  ];
}
