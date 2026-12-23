import type { GenerationType } from "./generation";

export type { GenerationType };

export const FEATURE_COSTS: Readonly<
  Record<GenerationType, number>
> = Object.freeze({
  chat: 1,
  code: 2,
  image: 5,
  // Default video price is the one-minute base; actual charges are duration-based server-side.
  video: 650,
  music: 10,
  voice: 5,
  // Image analysis is free; plan quotas are enforced by vision-analyze.
  vision: 0,
});

export function getFeatureCost(
  type: GenerationType
): number {
  return FEATURE_COSTS[type];
}

export function hasEnoughCoins(
  balance: number,
  type: GenerationType
): boolean {
  // Image pricing and daily allowance are enforced atomically by the server:
  // Free users get 5 images/day at zero coins; paid plans retain the 5-coin price.
  if (type === "image") return Number.isFinite(balance) && balance >= 0;

  return (
    Number.isFinite(balance) &&
    balance >=
      getFeatureCost(type)
  );
}


export const VIDEO_COIN_PRICE_PER_MINUTE = 650;

export function getVideoCost(durationSeconds: number): number {
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 900) {
    return 0;
  }
  return Math.ceil((durationSeconds * VIDEO_COIN_PRICE_PER_MINUTE) / 60);
}
