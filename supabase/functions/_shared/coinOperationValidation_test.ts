import { assertEquals } from "jsr:@std/assert@1";
import { isCoinOperation, isUuid, parseCoinAmount } from "./coinOperationValidation.ts";

Deno.test("coin amount accepts only positive safe JSON integers", () => {
  assertEquals(parseCoinAmount(1), 1);
  assertEquals(parseCoinAmount(250), 250);
  for (const value of ["1", "250", 0, -1, 1.25, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, null, undefined, {}]) {
    assertEquals(parseCoinAmount(value), null);
  }
});
Deno.test("coin operation accepts only charge and refund", () => {
  assertEquals(isCoinOperation("charge"), true);
  assertEquals(isCoinOperation("refund"), true);
  assertEquals(isCoinOperation("credit"), false);
  assertEquals(isCoinOperation(null), false);
});
Deno.test("coin reference accepts only UUID v4 values", () => {
  assertEquals(isUuid("550e8400-e29b-41d4-a716-446655440000"), true);
  assertEquals(isUuid("not-a-uuid"), false);
  assertEquals(isUuid("550e8400-e29b-71d4-a716-446655440000"), false);
  assertEquals(isUuid(null), false);
});
