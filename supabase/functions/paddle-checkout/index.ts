import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const PADDLE_API_KEY = Deno.env.get("PADDLE_API_KEY") ?? "";
const PADDLE_ENVIRONMENT = Deno.env.get("PADDLE_ENVIRONMENT") ?? "sandbox";
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

type CoinPackage = { price_id: string; coins: number };
type PackageMap = Record<string, CoinPackage>;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS_HEADERS });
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

function getPackages(): PackageMap {
  const raw = Deno.env.get("PADDLE_COIN_PACKAGES") ?? "";
  const parsed = JSON.parse(raw) as PackageMap;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("PADDLE_COIN_PACKAGES is not a valid package map.");
  }
  return parsed;
}

async function getUser(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const key = getSecretKey();
  if (!SUPABASE_URL || !key) throw new Error("Supabase server configuration is missing.");
  const admin = createClient(SUPABASE_URL, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await admin.auth.getUser(auth.slice(7).trim());
  if (error || !data.user) return null;
  return data.user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
    // This first integration stage is deliberately sandbox-only.
    if (PADDLE_ENVIRONMENT !== "sandbox") {
      return json({ success: false, error: "Paddle live mode is disabled in this release." }, 503);
    }
    if (!PADDLE_API_KEY) return json({ success: false, error: "Paddle Sandbox API key is not configured." }, 503);

    const user = await getUser(req);
    if (!user) return json({ success: false, error: "Authentication required." }, 401);

    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const packageKey = typeof body?.packageKey === "string" ? body.packageKey : "";
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(packageKey)) {
      return json({ success: false, error: "Invalid coin package." }, 400);
    }

    const packages = getPackages();
    const selected = packages[packageKey];
    if (!selected || !/^pri_[a-z0-9]{26}$/.test(selected.price_id) ||
        !Number.isSafeInteger(selected.coins) || selected.coins < 1 || selected.coins > 100000000) {
      return json({ success: false, error: "Coin package is not configured." }, 400);
    }

    const response = await fetch("https://sandbox-api.paddle.com/transactions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${PADDLE_API_KEY}`,
        "Content-Type": "application/json",
        "Paddle-Version": "1",
      },
      body: JSON.stringify({
        items: [{ price_id: selected.price_id, quantity: 1 }],
        collection_mode: "automatic",
        enable_checkout: true,
        checkout: { url: Deno.env.get("PADDLE_CHECKOUT_URL") || null },
        custom_data: {
          creova_user_id: user.id,
          creova_package_key: packageKey,
        },
      }),
    });

    const payload = await response.json().catch(() => ({})) as {
      data?: { id?: string; checkout?: { url?: string | null } | null };
      error?: { detail?: string };
    };
    if (!response.ok) {
      console.error("Paddle transaction creation failed:", response.status, payload.error?.detail ?? "unknown");
      return json({ success: false, error: "Paddle could not create the Sandbox checkout." }, 502);
    }

    const checkoutUrl = payload.data?.checkout?.url;
    const transactionId = payload.data?.id;
    if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://") ||
        typeof transactionId !== "string" || !transactionId.startsWith("txn_")) {
      return json({ success: false, error: "Paddle did not return a valid checkout URL." }, 502);
    }

    return json({ success: true, checkoutUrl, transactionId, environment: "sandbox" });
  } catch (error) {
    console.error("paddle-checkout error:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "Checkout creation failed." }, 500);
  }
});
