import { getVideoCost, VIDEO_COIN_PRICE_PER_MINUTE } from "../../services/featureCosts";

describe("duration-based Video Studio pricing", () => {
  it("uses the approved 650-coin per-minute rate", () => {
    expect(VIDEO_COIN_PRICE_PER_MINUTE).toBe(650);
  });

  it.each([
    [3, 33],
    [6, 65],
    [10, 109],
    [15, 163],
    [60, 650],
    [180, 1950],
    [300, 3250],
    [600, 6500],
    [900, 9750],
  ])("charges %i seconds as %i coins", (seconds, expectedCoins) => {
    expect(getVideoCost(seconds)).toBe(expectedCoins);
  });

  it.each([0, -1, 901, 1.5, Number.NaN])(
    "rejects invalid duration %s",
    (seconds) => {
      expect(getVideoCost(seconds)).toBe(0);
    },
  );
});
