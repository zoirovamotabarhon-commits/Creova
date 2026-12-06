export type CoinPackageKey =
  | "coins_100"
  | "coins_300"
  | "coins_700"
  | "coins_1500"
  | "coins_3500"
  | "coins_8000"
  | "coins_20000";

export type PaddleCoinPackage = {
  price_id: string;
  coins: number;
  price: string;
  price_amount: string;
  currency_code: "USD";
};

/**
 * Public Paddle Sandbox price catalogue.
 * Checkout, webhook validation, and the app coin shop share this source.
 */
export const PADDLE_COIN_PACKAGES: Readonly<Record<CoinPackageKey, PaddleCoinPackage>> = Object.freeze({
  coins_100: { price_id: "pri_01m8pg8d4btmvr6jk8aq95hcm9", coins: 100, price: "$2.99", price_amount: "299", currency_code: "USD" },
  coins_300: { price_id: "pri_01m8pgdzh80tz978j6dqe90wqx", coins: 300, price: "$7.99", price_amount: "799", currency_code: "USD" },
  coins_700: { price_id: "pri_01m8pgh46dphp84qffajkw991n", coins: 700, price: "$16.99", price_amount: "1699", currency_code: "USD" },
  coins_1500: { price_id: "pri_01m8pgpt4nqx6n2wx5awfdnhdp", coins: 1500, price: "$34.99", price_amount: "3499", currency_code: "USD" },
  coins_3500: { price_id: "pri_01m8pgs6k83xpxybjsyt7c88b2", coins: 3500, price: "$69.99", price_amount: "6999", currency_code: "USD" },
  coins_8000: { price_id: "pri_01m8pgvvk336kg3cz4rrzj334z", coins: 8000, price: "$149.99", price_amount: "14999", currency_code: "USD" },
  coins_20000: { price_id: "pri_01m8pgzxssr8gk4t9gg80hwe6e", coins: 20000, price: "$349.99", price_amount: "34999", currency_code: "USD" },
});

export const COIN_PACKAGE_OPTIONS = Object.freeze(
  Object.entries(PADDLE_COIN_PACKAGES).map(([key, pkg]) => ({
    key,
    coins: pkg.coins,
    price: pkg.price,
  })),
);

/**
 * Fail closed if the deployed webhook secret differs from the checkout catalogue.
 */
export function validatePaddleCoinPackages(raw: string): Record<string, { price_id: string; coins: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("PADDLE_COIN_PACKAGES must be valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("PADDLE_COIN_PACKAGES must be a JSON object.");
  }

  const configured = parsed as Record<string, unknown>;
  const expectedKeys = Object.keys(PADDLE_COIN_PACKAGES).sort();
  const configuredKeys = Object.keys(configured).sort();
  if (
    expectedKeys.length !== configuredKeys.length ||
    expectedKeys.some((key, index) => key !== configuredKeys[index])
  ) {
    throw new Error("PADDLE_COIN_PACKAGES keys do not match the checkout catalogue.");
  }

  const validated: Record<string, { price_id: string; coins: number }> = {};
  for (const key of expectedKeys) {
    const expected = PADDLE_COIN_PACKAGES[key as CoinPackageKey];
    const candidate = configured[key];
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      throw new Error("Invalid Paddle package configuration for " + key + ".");
    }
    const item = candidate as Record<string, unknown>;
    if (item.price_id !== expected.price_id || item.coins !== expected.coins) {
      throw new Error("Paddle package configuration mismatch for " + key + ".");
    }
    validated[key] = { price_id: expected.price_id, coins: expected.coins };
  }

  return validated;
}


/**
 * Validates the base Paddle price embedded in a transaction item against the
 * immutable catalogue. Amounts are integer minor units (cents for USD).
 */
export function matchesPaddleCoinPrice(
  pkg: PaddleCoinPackage,
  unitPrice: { amount?: unknown; currency_code?: unknown } | null | undefined,
): boolean {
  return Boolean(
    unitPrice &&
    typeof unitPrice.amount === "string" &&
    /^[0-9]+$/.test(unitPrice.amount) &&
    unitPrice.amount === pkg.price_amount &&
    unitPrice.currency_code === pkg.currency_code
  );
}
