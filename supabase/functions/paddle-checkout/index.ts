import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const PADDLE_API_KEY = Deno.env.get("PADDLE_API_KEY") ?? "";
const PADDLE_ENVIRONMENT = (Deno.env.get("PADDLE_ENVIRONMENT") ?? "sandbox").toLowerCase();

const PACKAGES: Record<string, { price_id: string; coins: number }> = {
  coins_100: { price_id: "pri_01m8pg8d4btmvr6jk8aq95hcm9", coins: 100 },
  coins_300: { price_id: "pri_01m8pgdzh80tz978j6dqe90wqx", coins: 300 },
  coins_700: { price_id: "pri_01m8pgh46dphp84qffajkw991n", coins: 700 },
  coins_1500: { price_id: "pri_01m8pgpt4nqx6n2wx5awfdnhdp", coins: 1500 },
  coins_3500: { price_id: "pri_01m8pgs6k83xpxybjsyt7c88b2", coins: 3500 },
  coins_8000: { price_id: "pri_01m8pgvvk336kg3cz4rrzj334z", coins: 8000 },
  coins_20000: { price_id: "pri_01m8pgzxssr8gk4t9gg80hwe6e", coins: 20000 },
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" },
});

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  if (!PADDLE_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) return json({ error: "Checkout is not configured." }, 503);
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return json({ error: "Authentication required." }, 401);

    const body = await req.json();
    const packageKey = typeof body?.package_key === "string" ? body.package_key : "";
    const pkg = PACKAGES[packageKey];
    if (!pkg) return json({ error: "Invalid package." }, 400);

    const apiBase = PADDLE_ENVIRONMENT === "production"
      ? "https://api.paddle.com"
      : "https://sandbox-api.paddle.com";
    const response = await fetch(apiBase + "/transactions", {
      method: "POST",
      headers: { Authorization: "Bearer " + PADDLE_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ price_id: pkg.price_id, quantity: 1 }],
        custom_data: { creova_user_id: user.id, creova_package_key: packageKey },
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      console.error("Paddle transaction creation failed", response.status);
      return json({ error: "Unable to start checkout." }, 502);
    }
    const checkoutUrl = payload?.data?.checkout?.url;
    if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://")) {
      return json({ error: "Paddle checkout URL was not returned." }, 502);
    }
    return json({ checkout_url: checkoutUrl });
  } catch (error) {
    console.error("paddle-checkout error", error);
    return json({ error: "Checkout request failed." }, 500);
  }
});
