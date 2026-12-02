import { TIER_CONFIGS, type SubscriptionTier } from '@/types';

export type PaidTier = Exclude<SubscriptionTier, 'free'>;

export function isPaidTier(tier: string): tier is PaidTier {
  return tier === 'starter' || tier === 'pro' || tier === 'agency';
}

/** Charge amount for Tranzila (uses tier USD monthly price). */
export function getTierPaymentAmount(tier: PaidTier): number {
  return TIER_CONFIGS[tier].priceUsd;
}
