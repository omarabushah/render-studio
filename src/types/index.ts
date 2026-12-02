// ─── Subscription Tiers ──────────────────────────────────────────────────────

/** Default monthly credit pool for new / reset users (free tier) */
export const DEFAULT_MONTHLY_CREDITS = 50;

export const SUBSCRIPTION_TIERS = ['free', 'starter', 'pro', 'agency'] as const;
export type SubscriptionTier = (typeof SUBSCRIPTION_TIERS)[number];

export interface TierConfig {
  id: SubscriptionTier;
  name: string;
  priceUsd: number;
  monthlyCredits: number;
  features: string[];
  color: string;
}

export const TIER_CONFIGS: Record<SubscriptionTier, TierConfig> = {
  free: {
    id: 'free',
    name: 'Free',
    priceUsd: 0,
    monthlyCredits: DEFAULT_MONTHLY_CREDITS,
    features: ['5 renders/mo', '1 floor plan', 'Community gallery access'],
    color: 'from-zinc-500 to-zinc-600',
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    priceUsd: 15,
    monthlyCredits: 500,
    features: ['50 renders/mo', '10 floor plans', '5 concept boards', 'Priority queue'],
    color: 'from-violet-500 to-purple-600',
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceUsd: 30,
    monthlyCredits: 1200,
    features: ['Unlimited renders', 'Unlimited floor plans', 'HD export', 'API access (soon)'],
    color: 'from-pink-500 to-rose-600',
  },
  agency: {
    id: 'agency',
    name: 'Agency',
    priceUsd: 60,
    monthlyCredits: 3000,
    features: ['Everything in Pro', 'Team seats (5)', 'White-label export', 'Dedicated support'],
    color: 'from-cyan-500 to-blue-600',
  },
};

// ─── Credit Actions ───────────────────────────────────────────────────────────

export const CREDIT_ACTIONS = [
  'render_standard',
  'render_hd',
  'floor_plan_generate',
  'floor_plan_edit',
  'concept_generate',
  'concept_variation',
  'inspiration_save',
] as const;
export type CreditAction = (typeof CREDIT_ACTIONS)[number];

export const CREDIT_COSTS: Record<CreditAction, number> = {
  render_standard: 10,
  render_hd: 20,
  floor_plan_generate: 15,
  floor_plan_edit: 5,
  concept_generate: 8,
  concept_variation: 4,
  inspiration_save: 1,
};

export interface CreditTransaction {
  id: string;
  action: CreditAction;
  cost: number;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

// ─── Credit State ─────────────────────────────────────────────────────────────

export interface CreditState {
  tier: SubscriptionTier;
  monthlyLimit: number;
  consumed: number;
  balance: number;
  /** Unix ms when credits were last refilled (rolling 24h window) */
  lastRefillTimestamp: number;
  transactions: CreditTransaction[];
}

// ─── Credit Context ───────────────────────────────────────────────────────────

export interface CreditContextValue extends CreditState {
  consumeCredits: (action: CreditAction, metadata?: Record<string, unknown>) => Promise<ConsumeResult>;
  /** Pull paid-tier credits from server after Tranzila checkout */
  syncBillingFromServer: (transactionId?: string) => Promise<void>;
  canAfford: (action: CreditAction) => boolean;
  getActionCost: (action: CreditAction) => number;
  isLoading: boolean;
}

export interface ConsumeResult {
  success: boolean;
  remainingBalance: number;
  error?: 'insufficient_credits' | 'service_error' | 'limit_reached';
}

// ─── User ─────────────────────────────────────────────────────────────────────

export type SupportedLocale = 'en' | 'ar' | 'he' | 'ru';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  locale: SupportedLocale;
  tier: SubscriptionTier;
  createdAt: number;
}

// ─── API Shapes (ready for OpenAI / Replicate) ────────────────────────────────

export interface RenderRequest {
  prompt: string;
  style: 'photorealistic' | 'sketch' | 'watercolor' | 'minimalist';
  roomType: 'living' | 'bedroom' | 'kitchen' | 'office' | 'exterior';
  hd: boolean;
}

export interface RenderResult {
  id: string;
  imageUrl: string;
  prompt: string;
  createdAt: number;
  creditsCost: number;
}

export interface FloorPlanRequest {
  dimensions: { width: number; height: number };
  rooms: string[];
  style: string;
}

export interface ConceptRequest {
  prompt: string;
  moodboard: string[];
  variations: number;
}
