import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const CLIENT_ID = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("GOOGLE_YOUTUBE_CLIENT_SECRET") ?? "";
const ENCRYPTION_KEY = Deno.env.get("YOUTUBE_TOKEN_ENCRYPTION_KEY") ?? "";
const MAX_BYTES = 128 * 1024 * 1024;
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
  if (!URL || !KEY || !CLIENT_ID || !CLIENT_SECRET || !ENCRYPTION_KEY) {
    return json({ success: false, error: "YouTube upload hali sozlanmagan. Google OAuth secrets talab qilinadi." }, 503);
  }
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
  const db = createClient(URL, KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: userData, error: userError } = await db.auth.getUser(auth.slice(7));
  if (userError || !userData.user) return json({ success: false, error: "Invalid session" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid JSON body" }, 400); }
  if (body.confirmed !== true) return json({ success: false, error: "Explicit upload confirmation is required" }, 400);
  const contentItemId = typeof body.contentItemId === "string" ? body.contentItemId : "";
  const generationId = typeof body.generationId === "string" ? body.generationId : "";
  if (!contentItemId || !generationId) return json({ success: false, error: "Content item and completed video IDs are required" }, 400);

  const { data: item, error: itemError } = await db.from("content_items")
    .select("id,user_id,status,title,description,tags,publish_privacy")
    .eq("id", contentItemId).eq("user_id", userData.user.id).maybeSingle();
  if (itemError || !item) return json({ success: false, error: "Content item not found" }, 404);
  if (!["awaiting_review", "ready_to_publish"].includes(item.status)) {
    return json({ success: false, error: "Content must be reviewed before upload" }, 409);
  }
  if (!item.title?.trim()) return json({ success: false, error: "Video title is required" }, 400);

  const { data: generation, error: generationError } = await db.from("generation_history")
    .select("id,type,status,metadata")
    .eq("id", generationId).eq("user_id", userData.user.id).maybeSingle();
  if (generationError || !generation || generation.type !== "video" || generation.status !== "completed") {
    return json({ success: false, error: "Only your own completed CREOVA video can be uploaded" }, 404);
  }
  const metadata = generation.metadata && typeof generation.metadata === "object" ? generation.metadata as Record<string, unknown> : {};
  const bucket = metadata.storageBucket;
  const path = metadata.storagePath;
  if (bucket !== "videos" || typeof path !== "string" || !path.startsWith(userData.user.id + "/")) {
    return json({ success: false, error: "Completed video is not stored in the expected private CREOVA video bucket" }, 409);
  }

  const { data: connection, error: connectionError } = await db.from("youtube_connections")
    .select("encrypted_refresh_token,token_iv")
    .eq("user_id", userData.user.id).maybeSingle();
  if (connectionError || !connection) return json({ success: false, error: "Connect your YouTube channel first" }, 409);

  const { data: signed, error: signedError } = await db.storage.from("videos").createSignedUrl(path, 900);
  if (signedError || !signed?.signedUrl) return json({ success: false, error: "CREOVA video file could not be opened" }, 404);

  const head = await fetch(signed.signedUrl, { method: "HEAD" });
  if (!head.ok) return json({ success: false, error: "CREOVA video file is unavailable" }, 404);
  const length = Number(head.headers.get("content-length") ?? 0);
  if (!Number.isFinite(length) || length <= 0) return json({ success: false, error: "Video file size is unknown" }, 409);
  if (length > MAX_BYTES) return json({ success: false, error: "This safe upload path supports videos up to 128 MiB. Larger uploads need a dedicated resumable worker." }, 413);

  const { data: claimed, error: claimError } = await db.from("content_items")
    .update({ status: "uploading", updated_at: new Date().toISOString() })
    .eq("id", item.id).eq("user_id", userData.user.id)
    .in("status", ["awaiting_review", "ready_to_publish"])
    .select("id").maybeSingle();
  if (claimError || !claimed) return json({ success: false, error: "Upload already started or content state changed" }, 409);

  let sessionCreated = false;
  try {
    const refreshToken = await decryptToken(connection.encrypted_refresh_token, connection.token_iv);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: refreshToken, grant_type: "refresh_token" }),
    });
    if (!tokenResponse.ok) throw new Error("Google access token refresh failed");
    const tokenData = await tokenResponse.json();
    const accessToken = typeof tokenData.access_token === "string" ? tokenData.access_token : "";
    if (!accessToken) throw new Error("Google access token missing");

    const privacy = item.publish_privacy === "public" || item.publish_privacy === "unlisted" ? item.publish_privacy : "private";
    const metadataBody = {
      snippet: {
        title: String(item.title).slice(0, 100),
        description: String(item.description ?? "").slice(0, 5000),
        tags: Array.isArray(item.tags) ? item.tags.slice(0, 30) : [],
        categoryId: "22",
      },
      status: { privacyStatus: privacy },
    };
    const initiate = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(length),
      },
      body: JSON.stringify(metadataBody),
    });
    if (!initiate.ok) throw new Error("YouTube upload session could not be created");
    const uploadUrl = initiate.headers.get("location");
    if (!uploadUrl) throw new Error("YouTube did not return an upload session");
    sessionCreated = true;

    const media = await fetch(signed.signedUrl);
    if (!media.ok || !media.body) throw new Error("CREOVA video download failed");
    const uploaded = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", "Content-Length": String(length) },
      body: media.body,
    });
    if (!uploaded.ok) {
      await db.from("content_items").update({ status: "upload_unknown", updated_at: new Date().toISOString() }).eq("id", item.id);
      return json({ success: false, status: "upload_unknown", error: "YouTube upload result is uncertain. Check your channel before retrying; CREOVA has blocked automatic retry to avoid duplicate uploads." }, 502);
    }
    const uploadedData = await uploaded.json();
    const videoId = typeof uploadedData.id === "string" ? uploadedData.id : "";
    if (!videoId) {
      await db.from("content_items").update({ status: "upload_unknown", updated_at: new Date().toISOString() }).eq("id", item.id);
      return json({ success: false, status: "upload_unknown", error: "YouTube response did not include a video ID. Check your channel before retrying." }, 502);
    }
    const { error: saveError } = await db.from("content_items").update({
      status: "uploaded",
      youtube_video_id: videoId,
      updated_at: new Date().toISOString(),
      metadata: { uploadSource: "creova", generationId, privacyStatus: privacy },
    }).eq("id", item.id).eq("user_id", userData.user.id);
    if (saveError) {
      return json({ success: false, status: "upload_unknown", videoId, error: "Video uploaded, but CREOVA could not save the upload record. Do not upload again." }, 502);
    }
    return json({ success: true, videoId, privacyStatus: privacy, url: "https://www.youtube.com/watch?v=" + videoId });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    await db.from("content_items").update({
      status: sessionCreated ? "upload_unknown" : "awaiting_review",
      updated_at: new Date().toISOString(),
    }).eq("id", item.id).eq("user_id", userData.user.id);
    console.error("youtube-upload failed:", message);
    return json({ success: false, status: sessionCreated ? "upload_unknown" : "awaiting_review", error: sessionCreated ? "Upload result is uncertain. Check YouTube before any retry." : message }, 502);
  }
});
