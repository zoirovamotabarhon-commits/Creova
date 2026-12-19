import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
const URL = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const ENCRYPTION_KEY = Deno.env.get("YOUTUBE_TOKEN_ENCRYPTION_KEY") ?? "";
const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers });
function fromB64(value: string) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }
async function decryptToken(cipherText: string, ivText: string) {
  const raw = fromB64(ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error("Invalid encryption key");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivText) }, key, fromB64(cipherText));
  return new TextDecoder().decode(plain);
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (!URL || !KEY) return json({ success: false, error: "Server configuration unavailable" }, 503);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
  const db = createClient(URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: userData, error: userError } = await db.auth.getUser(auth.slice(7));
  if (userError || !userData.user) return json({ success: false, error: "Invalid session" }, 401);
  const { data, error } = await db.from("youtube_connections").select("encrypted_refresh_token,token_iv").eq("user_id", userData.user.id).maybeSingle();
  if (error) return json({ success: false, error: "Connection lookup failed" }, 500);
  if (!data) return json({ success: true, disconnected: true });
  try {
    const token = await decryptToken(data.encrypted_refresh_token, data.token_iv);
    await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(token), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  } catch (error) {
    console.warn("YouTube token revocation could not be confirmed:", error);
  }
  const { error: deleteError } = await db.from("youtube_connections").delete().eq("user_id", userData.user.id);
  if (deleteError) return json({ success: false, error: "Could not remove the stored connection" }, 500);
  return json({ success: true, disconnected: true });
});
