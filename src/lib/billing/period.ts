/** Monthly subscription billing period (30 days). */
export const BILLING_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export function computePeriodEnd(fromTimestamp: number): number {
  return fromTimestamp + BILLING_PERIOD_MS;
}
