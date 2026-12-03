import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { validatePaddleCoinPackages } from "../../../constants/coinPackages.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const WEBHOOK_SECRET = Deno.env.get("PADDLE_WEBHOOK_SECRET") ?? "";

type CoinPackage = { price_id: string; coins: number };
type PaddleEvent = {
  event_id?: string;
  event_type?: string;
  data?: {
    id?: string;
    status?: string;
    custom_data?: { creova_user_id?: string; creova_package_key?: string } | null;
    items?: Array<{ price?: { id?: string }; price_id?: string; quantity?: number }>;
  };
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSecretKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return typeof keys.default === "string" ? keys.default : "";
  } catch {
    return "";
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifyPaddleSignature(rawBody: string, header: string): Promise<boolean> {
  const parts = header.split(";").map((part) => part.trim());
  const timestamp = parts.find((part) => part.startsWith("ts="))?.slice(3);
  const signatures = parts.filter((part) => part.startsWith("h1=")).map((part) => part.slice(3));
  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) return false;

  // Accept a five-minute timestamp tolerance to accommodate webhook delivery and retries.
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isSafeInteger(ageSeconds) || ageSeconds > 300) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}:${rawBody}`),
  );
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((signature) => constantTimeEqual(signature.toLowerCase(), expected));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  if (!WEBHOOK_SECRET) return json({ success: false, error: "Webhook is not configured." }, 503);

  try {
    const rawBody = await req.text();
    const signature = req.headers.get("Paddle-Signature") ?? "";
    if (!await verifyPaddleSignature(rawBody, signature)) {
      return json({ success: false, error: "Invalid Paddle signature." }, 401);
    }

    const event = JSON.parse(rawBody) as PaddleEvent;
    if (event.event_type !== "transaction.completed") {
      return json({ success: true, ignored: true });
    }

    const data = event.data;
    const eventId = event.event_id ?? "";
    const transactionId = data?.id ?? "";
    const custom = data?.custom_data;
    const userId = custom?.creova_user_id ?? "";
    const packageKey = custom?.creova_package_key ?? "";
    if (!/^evt_[a-z0-9]{26}$/.test(eventId) ||
        !/^txn_[a-z0-9]{26}$/.test(transactionId) ||
        data?.status !== "completed" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return json({ success: false, error: "Invalid completed transaction payload." }, 400);
    }

    let packages: Record<string, CoinPackage>;
    try {
      packages = validatePaddleCoinPackages(Deno.env.get("PADDLE_COIN_PACKAGES") ?? "");
    } catch (configurationError) {
      console.error("PADDLE_COIN_PACKAGES is missing or does not match the checkout package catalogue.", configurationError);
      return json({ success: false, error: "Coin purchase configuration is unavailable." }, 503);
    }
    const selected = packages[packageKey];
    const items = data?.items ?? [];
    if (!selected || items.length !== 1) {
      return json({ success: false, error: "Unknown coin package." }, 400);
    }
    const priceId = items[0].price?.id ?? items[0].price_id;
    if (priceId !== selected.price_id || items[0].quantity !== 1 ||
        !Number.isSafeInteger(selected.coins) || selected.coins < 1 || selected.coins > 100000000) {
      return json({ success: false, error: "Paid item does not match the configured coin package." }, 400);
    }

    const serviceKey = getSecretKey();
    if (!SUPABASE_URL || !serviceKey) throw new Error("Supabase server configuration is missing.");
    const admin = createClient(SUPABASE_URL, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: result, error } = await admin.rpc("credit_paddle_coin_purchase", {
      p_event_id: eventId,
      p_paddle_transaction_id: transactionId,
      p_user_id: userId,
      p_coins: selected.coins,
      p_metadata: { package_key: packageKey },
    });
    if (error) throw error;

    const row = Array.isArray(result) ? result[0] : result;
    return json({ success: true, duplicate: Boolean(row?.duplicate) });
  } catch (error) {
    console.error("paddle-webhook error:", error);
    return json({ success: false, error: "Webhook processing failed." }, 500);
  }
});
