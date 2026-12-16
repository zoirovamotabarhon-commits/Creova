import { verifyPaddleSignature } from "./paddleSignature.ts";

const SECRET = "test-only-paddle-webhook-secret";
const NOW_MS = 1_800_000_000_000;
const BODY = '{"event_type":"transaction.completed","data":{"status":"completed"}}';

async function signatureFor(body: string, timestamp: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}:${body}`),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `ts=${timestamp};h1=${hex}`;
}

Deno.test("accepts a valid Paddle HMAC signature", async () => {
  const timestamp = Math.floor(NOW_MS / 1000);
  const header = await signatureFor(BODY, timestamp);
  if (!await verifyPaddleSignature(BODY, header, SECRET, NOW_MS)) {
    throw new Error("Expected valid Paddle signature to pass.");
  }
});

Deno.test("rejects a changed request body", async () => {
  const timestamp = Math.floor(NOW_MS / 1000);
  const header = await signatureFor(BODY, timestamp);
  if (await verifyPaddleSignature(BODY + " ", header, SECRET, NOW_MS)) {
    throw new Error("Changed request body must fail signature verification.");
  }
});

Deno.test("rejects timestamps outside the five-minute tolerance", async () => {
  const timestamp = Math.floor(NOW_MS / 1000) - 301;
  const header = await signatureFor(BODY, timestamp);
  if (await verifyPaddleSignature(BODY, header, SECRET, NOW_MS)) {
    throw new Error("Expired Paddle signature must be rejected.");
  }
});

Deno.test("rejects missing or malformed signatures and missing secrets", async () => {
  const timestamp = Math.floor(NOW_MS / 1000);
  const validHeader = await signatureFor(BODY, timestamp);
  const invalid = await Promise.all([
    verifyPaddleSignature(BODY, "", SECRET, NOW_MS),
    verifyPaddleSignature(BODY, "ts=nope;h1=abcd", SECRET, NOW_MS),
    verifyPaddleSignature(BODY, validHeader, "", NOW_MS),
  ]);
  if (invalid.some(Boolean)) throw new Error("Malformed signature inputs must be rejected.");
});

Deno.test("accepts a valid signature among rotated h1 signatures", async () => {
  const timestamp = Math.floor(NOW_MS / 1000);
  const validHeader = await signatureFor(BODY, timestamp);
  const header = validHeader + ";h1=00";
  if (!await verifyPaddleSignature(BODY, header, SECRET, NOW_MS)) {
    throw new Error("Valid rotated signature should be accepted.");
  }
});
