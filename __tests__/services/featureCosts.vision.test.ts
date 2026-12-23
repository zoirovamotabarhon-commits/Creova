import { FEATURE_COSTS, getFeatureCost, hasEnoughCoins } from "../../services/featureCosts";
import { PLANS } from "../../constants/plans";

describe("free image analysis policy", () => {
  it("charges zero coins for image analysis", () => {
    expect(FEATURE_COSTS.vision).toBe(0);
    expect(getFeatureCost("vision")).toBe(0);
    expect(hasEnoughCoins(0, "vision")).toBe(true);
  });

  it("keeps paid image pricing but lets the server apply the free daily allowance", () => {
    expect(getFeatureCost("image")).toBe(5);
    expect(hasEnoughCoins(0, "image")).toBe(true);
    expect(hasEnoughCoins(5, "image")).toBe(true);
  });

  it("sets the agreed per-plan image analysis quotas", () => {
    expect(PLANS.free.featureLimits.vision).toEqual({
      count: 10,
      period: "day",
    });
    expect(PLANS.premium.featureLimits.vision).toEqual({
      count: 50,
      period: "month",
    });
    expect(PLANS.pro.featureLimits.vision).toEqual({
      count: 200,
      period: "month",
    });
  });
});
