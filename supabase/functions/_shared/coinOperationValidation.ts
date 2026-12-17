export type CoinOperation = "charge" | "refund";
export function isCoinOperation(value: unknown): value is CoinOperation {
  return value === "charge" || value === "refund";
}
export function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
/** Accept JSON numbers only; never coerce numeric strings into coin amounts. */
export function parseCoinAmount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}
