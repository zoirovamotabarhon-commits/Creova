import {
  COIN_PACKAGE_OPTIONS,
  PADDLE_COIN_PACKAGES,
  validatePaddleCoinPackages,
} from "../../constants/coinPackages";

describe("Paddle coin package catalogue", () => {
  const expectedEnvironmentValue = () =>
    JSON.stringify(
      Object.fromEntries(
        Object.entries(PADDLE_COIN_PACKAGES).map(([key, value]) => [
          key,
          { price_id: value.price_id, coins: value.coins },
        ]),
      ),
    );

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

  it("accepts the exact PADDLE_COIN_PACKAGES environment mapping", () => {
    expect(validatePaddleCoinPackages(expectedEnvironmentValue())).toEqual(
      Object.fromEntries(
        Object.entries(PADDLE_COIN_PACKAGES).map(([key, value]) => [
          key,
          { price_id: value.price_id, coins: value.coins },
        ]),
      ),
    );
  });

  it("rejects a stale or incorrect Paddle price ID", () => {
    const config = JSON.parse(expectedEnvironmentValue());
    config.coins_100.price_id = "pri_wrong";
    expect(() => validatePaddleCoinPackages(JSON.stringify(config))).toThrow(/mismatch/);
  });

  it("rejects a mismatched coin quantity", () => {
    const config = JSON.parse(expectedEnvironmentValue());
    config.coins_300.coins = 301;
    expect(() => validatePaddleCoinPackages(JSON.stringify(config))).toThrow(/mismatch/);
  });

  it("rejects missing and unexpected package keys", () => {
    const missing = JSON.parse(expectedEnvironmentValue());
    delete missing.coins_20000;
    expect(() => validatePaddleCoinPackages(JSON.stringify(missing))).toThrow(/keys/);

    const extra = JSON.parse(expectedEnvironmentValue());
    extra.coins_999 = { price_id: "pri_unknown", coins: 999 };
    expect(() => validatePaddleCoinPackages(JSON.stringify(extra))).toThrow(/keys/);
  });

  it("rejects empty, malformed, and non-object configuration", () => {
    expect(() => validatePaddleCoinPackages("")).toThrow(/valid JSON/);
    expect(() => validatePaddleCoinPackages("{broken")).toThrow(/valid JSON/);
    expect(() => validatePaddleCoinPackages("[]")).toThrow(/JSON object/);
  });
});
