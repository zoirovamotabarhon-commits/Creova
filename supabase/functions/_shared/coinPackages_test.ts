import { matchesPaddleCoinPrice, PADDLE_COIN_PACKAGES, validatePaddleCoinPackages } from "./coinPackages.ts";

Deno.test("accepts the committed seven-package catalogue", () => {
  const validated = validatePaddleCoinPackages(JSON.stringify(PADDLE_COIN_PACKAGES));
  if (Object.keys(validated).length !== 7) throw new Error("Expected seven coin packages.");
});

Deno.test("matches only the exact Paddle price amount and currency", () => {
  const pkg = PADDLE_COIN_PACKAGES.coins_100;
  if (!matchesPaddleCoinPrice(pkg, { amount: "299", currency_code: "USD" })) {
    throw new Error("Expected exact USD package price to match.");
  }
  if (matchesPaddleCoinPrice(pkg, { amount: "298", currency_code: "USD" })) {
    throw new Error("Incorrect amount must not match.");
  }
  if (matchesPaddleCoinPrice(pkg, { amount: "299", currency_code: "EUR" })) {
    throw new Error("Incorrect currency must not match.");
  }
  if (matchesPaddleCoinPrice(pkg, { amount: 299, currency_code: "USD" })) {
    throw new Error("Non-string minor-unit amount must not match.");
  }
});

Deno.test("rejects missing or tampered package catalogue entries", () => {
  const parsed = JSON.parse(JSON.stringify(PADDLE_COIN_PACKAGES));
  delete parsed.coins_100;
  let missingRejected = false;
  try { validatePaddleCoinPackages(JSON.stringify(parsed)); } catch { missingRejected = true; }
  if (!missingRejected) throw new Error("Missing package must be rejected.");

  const tampered = JSON.parse(JSON.stringify(PADDLE_COIN_PACKAGES));
  tampered.coins_100.coins = 999999;
  let mismatchRejected = false;
  try { validatePaddleCoinPackages(JSON.stringify(tampered)); } catch { mismatchRejected = true; }
  if (!mismatchRejected) throw new Error("Tampered package must be rejected.");
});
