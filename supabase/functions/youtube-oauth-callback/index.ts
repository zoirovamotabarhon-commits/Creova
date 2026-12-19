import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const CLIENT_ID = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_SECRET") ?? "";
const REDIRECT_URI = Deno.env.get("GOOGLE_YOUTUBE_REDIRECT_URI") ?? "";
const ENCRYPTION_KEY = Deno.env.get("YOUTUBE_TOKEN_ENCRYPTION_KEY") ?? "";
const APP_LINK = Deno.env.get("CREOVA_YOUTUBE_DEEP_LINK") ?? "creova://content-studio";

function b64(bytes: Uint8Array) { return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")); }
function fromB64(value: string) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }
async function encryptToken(token: string) {
  const keyBytes = fromB64(ENCRYPTION_KEY);
  if (keyBytes.length !== 32) throw new Error("YOUTUBE_TOKEN_ENCRYPTION_KEY must be base64-encoded 32 bytes");
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(token));
  return { encrypted: b64(new Uint8Array(cipher)), iv: b64(iv) };
}
function redirect(ok: boolean, reason?: string) {
  const target = new URL(APP_LINK);
  target.searchParams.set("youtube", ok ? "connected" : "error");
  if (reason) target.searchParams.set("reason", reason.slice(0, 100));
  return Response.redirect(target.toString(), 302);
}

Deno.serve(async (req) => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  const query = new URL(req.url).searchParams;
  const code = query.get("code") ?? "";
  const state = query.get("state") ?? "";
  if (query.get("error") || !code || !state || !SUPABASE_URL || !KEY || !CLIENT_ID || !CLIENT_SECRET || !REDIRECT_URI || !ENCRYPTION_KEY) {
    return redirect(false, "oauth_not_configured_or_denied");
  }
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
    const stateHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const db = createClient(SUPABASE_URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: pending, error: stateError } = await db.from("youtube_oauth_states")
      .select("state_hash,user_id,expires_at,used_at")
      .eq("state_hash", stateHash).is("used_at", null).gt("expires_at", new Date().toISOString()).maybeSingle();
    if (stateError || !pending) return redirect(false, "invalid_or_expired_state");
    const { data: claimed, error: claimError } = await db.from("youtube_oauth_states")
      .update({ used_at: new Date().toISOString() })
      .eq("state_hash", stateHash).is("used_at", null).select("user_id").maybeSingle();
    if (claimError || !claimed) return redirect(false, "state_already_used");

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT_URI, grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return redirect(false, "token_exchange_failed");
    const tokens = await tokenResponse.json();
    if (typeof tokens.refresh_token !== "string" || !tokens.refresh_token) {
      return redirect(false, "google_did_not_return_refresh_token");
    }

    const channelResponse = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
      headers: { Authorization: "Bearer " + tokens.access_token },
    });
    const channelData = channelResponse.ok ? await channelResponse.json() : {};
    const channel = Array.isArray(channelData.items) ? channelData.items[0] : null;
    const encrypted = await encryptToken(tokens.refresh_token);
    const { error: saveError } = await db.from("youtube_connections").upsert({
      user_id: claimed.user_id,
      channel_id: typeof channel?.id === "string" ? channel.id : null,
      channel_title: typeof channel?.snippet?.title === "string" ? channel.snippet.title : null,
      encrypted_refresh_token: encrypted.encrypted,
      token_iv: encrypted.iv,
      granted_scope: typeof tokens.scope === "string" ? tokens.scope : "",
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (saveError) return redirect(false, "connection_save_failed");
    return redirect(true);
  } catch (error) {
    console.error("youtube-oauth-callback failed:", error);
    return redirect(false, "callback_failed");
  }
});
