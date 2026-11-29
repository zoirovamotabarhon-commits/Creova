/**
 * CREOVA subscription plan catalog.
 *
 * Vision analysis is free on every plan and has its own server-enforced quota:
 * Free 10/day, Premium 50/month, Pro 200/month.
 */

export type SubscriptionPlanId = "free" | "premium" | "pro";
export type LimitPeriod = "day" | "month";

export interface FeatureLimit {
  count: number;
  period: LimitPeriod;
}

export interface SubscriptionFeatureLimits {
  chat: FeatureLimit;
  image: FeatureLimit;
  music: FeatureLimit;
  video: FeatureLimit;
  vision: FeatureLimit;
}

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  translationKey: string;
  monthlyPrice: number;
  yearlyPrice: number;
  currency: "USD";
  monthlyAiLimit: number;
  monthlyProjectLimit: number;
  storageLimitMb: number;
  featureLimits: SubscriptionFeatureLimits;
  ads: boolean;
  premiumFeatures: boolean;
  prioritySupport: boolean;
}

export const PLANS: Readonly<Record<SubscriptionPlanId, SubscriptionPlan>> = {
  free: {
    id: "free",
    name: "Free",
    translationKey: "premium.plans.free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    currency: "USD",
    monthlyAiLimit: 10,
    monthlyProjectLimit: 5,
    storageLimitMb: 100,
    featureLimits: {
      chat: { count: 10, period: "day" },
      image: { count: 5, period: "day" },
      music: { count: 1, period: "month" },
      video: { count: 1, period: "month" },
      vision: { count: 10, period: "day" },
    },
    ads: true,
    premiumFeatures: false,
    prioritySupport: false,
  },
  premium: {
    id: "premium",
    name: "Premium",
    translationKey: "premium.plans.premium",
    monthlyPrice: 8.99,
    yearlyPrice: 79.99,
    currency: "USD",
    monthlyAiLimit: 80,
    monthlyProjectLimit: 100,
    storageLimitMb: 5000,
    featureLimits: {
      chat: { count: 80, period: "month" },
      image: { count: 30, period: "month" },
      music: { count: 5, period: "month" },
      video: { count: 3, period: "month" },
      vision: { count: 50, period: "month" },
    },
    ads: false,
    premiumFeatures: true,
    prioritySupport: false,
  },
  pro: {
    id: "pro",
    name: "Pro",
    translationKey: "premium.plans.pro",
    monthlyPrice: 18.99,
    yearlyPrice: 159.99,
    currency: "USD",
    monthlyAiLimit: 300,
    monthlyProjectLimit: 500,
    storageLimitMb: 25000,
    featureLimits: {
      chat: { count: 300, period: "month" },
      image: { count: 100, period: "month" },
      music: { count: 15, period: "month" },
      video: { count: 10, period: "month" },
      vision: { count: 200, period: "month" },
    },
    ads: false,
    premiumFeatures: true,
    prioritySupport: true,
  },
};

export const DEFAULT_PLAN: SubscriptionPlanId = "free";

export function getPlan(
  planId: SubscriptionPlanId | null | undefined,
): SubscriptionPlan {
  return PLANS[planId ?? DEFAULT_PLAN] ?? PLANS[DEFAULT_PLAN];
}

export function isPaidPlan(
  planId: SubscriptionPlanId | null | undefined,
): boolean {
  return planId === "premium" || planId === "pro";
}

export function isPremiumOrHigher(
  planId: SubscriptionPlanId | null | undefined,
): boolean {
  return isPaidPlan(planId);
}
