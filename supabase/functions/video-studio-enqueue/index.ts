import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
    if (!SUPABASE_URL || !SERVICE_KEY) {
      return json({ success: false, error: "Supabase server configuration is missing." }, 500);
    }
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) {
      return json({ success: false, error: "Authentication required." }, 401);
    }
    const client = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await client.auth.getUser(authorization.slice(7).trim());
    if (error || !data.user) {
      return json({ success: false, error: "Invalid or expired session." }, 401);
    }

    return json({
      success: false,
      error: "Long-form Video Studio is temporarily unavailable while its next AI video provider is being connected. No coins were charged and no generation was queued.",
      providerGenerationStarted: false,
      coinsCharged: false,
    }, 503);
  } catch (error) {
    console.error("video-studio-enqueue unavailable:", error);
    return json({
      success: false,
      error: "Video Studio is temporarily unavailable. No coins were charged and no generation was queued.",
      providerGenerationStarted: false,
      coinsCharged: false,
    }, 503);
  }
});
