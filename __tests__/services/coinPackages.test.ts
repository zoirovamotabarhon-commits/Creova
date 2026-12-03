import { COIN_PACKAGE_OPTIONS, PADDLE_COIN_PACKAGES } from "../../constants/coinPackages";

describe("Paddle coin package catalogue", () => {
  it("keeps all seven Sandbox packages and their displayed prices", () => {
    expect(COIN_PACKAGE_OPTIONS).toHaveLength(7);
    expect(COIN_PACKAGE_OPTIONS).toEqual([
      { key: "coins_100", coins: 100, price: "$2.99" },
      { key: "coins_300", coins: 300, price: "$7.99" },
      { key: "coins_700", coins: 700, price: "$16.99" },
      { key: "coins_1500", coins: 1500, price: "$34.99" },
      { key: "coins_3500", coins: 3500, price: "$69.99" },
      { key: "coins_8000", coins: 8000, price: "$149.99" },
      { key: "coins_20000", coins: 20000, price: "$349.99" },
    ]);
  });

  it("has unique Paddle Sandbox price IDs and positive coin quantities", () => {
    const entries = Object.values(PADDLE_COIN_PACKAGES);
    expect(new Set(entries.map((pkg) => pkg.price_id)).size).toBe(entries.length);
    for (const pkg of entries) {
      expect(pkg.price_id).toMatch(/^pri_[a-z0-9]+$/);
      expect(pkg.coins).toBeGreaterThan(0);
    }
  });
});
