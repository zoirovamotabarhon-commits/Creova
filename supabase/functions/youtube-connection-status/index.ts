import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
const URL = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (!URL || !KEY) return json({ success: false, error: "Server configuration unavailable" }, 503);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
  const db = createClient(URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: userData, error: userError } = await db.auth.getUser(auth.slice(7));
  if (userError || !userData.user) return json({ success: false, error: "Invalid session" }, 401);
  const { data, error } = await db.from("youtube_connections").select("channel_id,channel_title,connected_at,granted_scope").eq("user_id", userData.user.id).maybeSingle();
  if (error) return json({ success: false, error: "Connection status unavailable" }, 500);
  return json({ success: true, connected: Boolean(data), connection: data ? { channelId: data.channel_id, channelTitle: data.channel_title, connectedAt: data.connected_at, scope: data.granted_scope } : null });
});
