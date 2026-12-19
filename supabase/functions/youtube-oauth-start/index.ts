import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const CLIENT_ID = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_ID") ?? "";\nconst CLIENT_SECRET = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_SECRET") ?? "";\nconst ENCRYPTION_KEY = Deno.env.get("YOUTUBE_TOKEN_ENCRYPTION_KEY") ?? "";
const REDIRECT_URI = Deno.env.get("GOOGLE_YOUTUBE_REDIRECT_URI") ?? "";

const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !KEY || !CLIENT_ID || !CLIENT_SECRET || !REDIRECT_URI || !ENCRYPTION_KEY) {
    return json({ success: false, error: "YouTube OAuth hali sozlanmagan. Google OAuth secrets talab qilinadi." }, 503);
  }
  try {\n    if (Uint8Array.from(atob(ENCRYPTION_KEY), (value) => value.charCodeAt(0)).length !== 32) {\n      return json({ success: false, error: "YouTube encryption key must be base64-encoded 32 bytes." }, 503);\n    }\n  } catch {\n    return json({ success: false, error: "YouTube encryption key is invalid." }, 503);\n  }\n  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
  const db = createClient(SUPABASE_URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: userData, error: userError } = await db.auth.getUser(auth.slice(7));
  if (userError || !userData.user) return json({ success: false, error: "Invalid session" }, 401);

  const stateBytes = crypto.getRandomValues(new Uint8Array(32));
  const state = Array.from(stateBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
  const stateHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const { error } = await db.from("youtube_oauth_states").insert({
    state_hash: stateHash,
    user_id: userData.user.id,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (error) return json({ success: false, error: "OAuth state yaratilmadi" }, 500);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return json({ success: true, authorizationUrl: authUrl.toString() });
});
