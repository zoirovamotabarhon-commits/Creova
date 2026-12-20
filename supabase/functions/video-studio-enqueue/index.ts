import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { normalizeVideoSubtitleStyle } from "../_shared/videoSubtitleStyle.ts";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const ENABLED = Deno.env.get("VIDEO_STUDIO_ENABLED") === "true";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const admin = () => createClient(URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);

  try {
    if (!URL || !SERVICE_KEY) {
      return json({ success: false, error: "Supabase server configuration is missing." }, 500);
    }
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) {
      return json({ success: false, error: "Authentication required." }, 401);
    }
    const client = admin();
    const { data: auth, error: authError } = await client.auth.getUser(authorization.slice(7).trim());
    if (authError || !auth.user) {
      return json({ success: false, error: "Invalid or expired session." }, 401);
    }

    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const generationId = typeof body?.generationId === "string" ? body.generationId.trim() : "";
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const duration = Number(body?.targetDurationSeconds);
    const aspect = body?.aspectRatio ?? "16:9";
    const rawSubtitleSettings = body?.subtitleSettings;
    const subtitleSettings = rawSubtitleSettings && typeof rawSubtitleSettings === "object" && !Array.isArray(rawSubtitleSettings)
      ? rawSubtitleSettings as Record<string, unknown>
      : { enabled: false };
    const subtitleEnabled = subtitleSettings.enabled === true;
    const supportedSubtitleLanguages = new Set(["ar", "az", "bg", "bn", "cs", "da", "de", "el", "en", "es", "et", "fa", "fi", "fr", "he", "hi", "hr", "hu", "hy", "id", "it", "ja", "ka", "kk", "ko", "ky", "lt", "lv", "ms", "nl", "no", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sv", "sw", "tg", "th", "tr", "uk", "ur", "uz", "vi", "zh"]);
    let validatedSubtitleSettings: Record<string, unknown> = {
      enabled: false,
      language: "uz",
      cues: [],
    };

    if (subtitleEnabled) {
      const language = typeof subtitleSettings.language === "string" ? subtitleSettings.language.toLowerCase() : "";
      const cues = subtitleSettings.cues;
      if (!supportedSubtitleLanguages.has(language)) {
        return json({ success: false, error: "Unsupported subtitle language." }, 400);
      }
      let normalizedStyle;
      try {
        normalizedStyle = normalizeVideoSubtitleStyle(subtitleSettings.style);
      } catch (styleError) {
        return json({
          success: false,
          error: styleError instanceof Error ? styleError.message : "Invalid subtitle style.",
        }, 400);
      }
      if (!Array.isArray(cues) || cues.length === 0 || cues.length > 10000) {
        return json({ success: false, error: "Provide 1–10,000 timed subtitle cues." }, 400);
      }
      let previousEnd = 0;
      for (const item of cues) {
        if (!item || typeof item !== "object") {
          return json({ success: false, error: "Invalid subtitle cue." }, 400);
        }
        const cue = item as Record<string, unknown>;
        if (!Number.isInteger(cue.startMs) || !Number.isInteger(cue.endMs) ||
            Number(cue.startMs) < previousEnd || Number(cue.endMs) <= Number(cue.startMs) ||
            Number(cue.endMs) > duration * 1000 ||
            typeof cue.text !== "string" || !cue.text.trim() || cue.text.length > 5000) {
          return json({ success: false, error: "Subtitle cues must be valid, ordered, non-overlapping and within the video duration." }, 400);
        }
        previousEnd = Number(cue.endMs);
      }
      validatedSubtitleSettings = {
        enabled: true,
        language,
        cues,
        style: normalizedStyle,
      };
    }

    if (!/^[0-9a-f-]{36}$/i.test(generationId)) {
      return json({ success: false, error: "A valid generationId is required." }, 400);
    }
    if (!prompt || prompt.length > 9000) {
      return json({ success: false, error: "Prompt must contain 1-9000 characters." }, 400);
    }
    if (!Number.isInteger(duration) || duration < 3 || duration > 900) {
      return json({ success: false, error: "Video duration must be between 3 and 900 seconds." }, 400);
    }
    if (aspect !== "16:9" && aspect !== "9:16" && aspect !== "1:1") {
      return json({ success: false, error: "Supported final aspect ratios are 16:9, 9:16 or 1:1." }, 400);
    }

    // Create the free-test generation and queue row atomically in the database.
    // The RPC enforces the global three-tests/30-days cap and never debits coins.
    if (duration !== 60 || aspect !== "9:16" || subtitleEnabled) {
      return json({ success: false, error: "Free test mode is limited to 60 seconds, 9:16 and no subtitles." }, 400);
    }
    const rendererSecret = Deno.env.get("VIDEO_RENDERER_SECRET") ?? "";
    const rendererUrl = "https://creova-video-renderer-91ja.onrender.com";
    if (!rendererSecret) {
      return json({ success: false, error: "Free renderer authentication is not configured; no coins were charged." }, 503);
    }
    const { data: existing, error: existingError } = await client
      .from("generation_history")
      .select("id,status,metadata,result_url")
      .eq("id", generationId)
      .eq("user_id", auth.user.id)
      .eq("type", "video")
      .maybeSingle();
    if (existingError) throw existingError;

    let jobId = "";
    if (existing) {
      const metadata = existing.metadata && typeof existing.metadata === "object"
        ? existing.metadata as Record<string, unknown>
        : {};
      if (metadata.freeTestMode !== true || typeof metadata.videoStudioJobId !== "string") {
        return json({ success: false, error: "This generation ID is already used by another video request." }, 409);
      }
      if (existing.status === "completed" && typeof existing.result_url === "string") {
        return json({
          success: true, generationId, videoId: generationId, videoUrl: existing.result_url,
          status: "completed", durationSeconds: 60, aspectRatio: "9:16", coinCost: 0, coinsCharged: false,
        });
      }
      if (existing.status !== "processing") {
        return json({ success: false, error: "The existing free-test generation is not recoverable." }, 409);
      }
      jobId = metadata.videoStudioJobId;
    } else {
      const { data: created, error: createError } = await client.rpc("create_video_studio_free_test_job", {
        p_generation_id: generationId,
        p_user_id: auth.user.id,
        p_prompt: prompt,
        p_target_duration_seconds: 60,
        p_aspect_ratio: "9:16",
        p_subtitle_settings: { enabled: false, language: "uz", cues: [] },
      });
      if (createError) {
        return json({ success: false, error: createError.message, coinsCharged: false }, 429);
      }
      const createdJob = Array.isArray(created) ? created[0] : created;
      if (!createdJob || createdJob.success !== true || typeof createdJob.jobId !== "string") {
        return json({ success: false, error: "The free-test job could not be created.", coinsCharged: false }, 500);
      }
      jobId = createdJob.jobId;
    }

    const renderResponse = await fetch(new globalThis.URL("/render-free-test", rendererUrl), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + rendererSecret },
      body: JSON.stringify({ generationId, userId: auth.user.id, jobId, prompt, aspectRatio: "9:16" }),
      signal: AbortSignal.timeout(140000),
    });
    const renderResult = await renderResponse.json().catch(() => ({}));
    if (!renderResponse.ok || renderResult.success !== true) {
      return json({
        success: false,
        generationId,
        error: typeof renderResult.error === "string" ? renderResult.error : "Free FFmpeg rendering failed.",
        coinsCharged: false,
        paidGenerationStarted: false,
      }, renderResponse.status >= 400 && renderResponse.status < 600 ? renderResponse.status : 502);
    }
    return json({
      ...renderResult,
      generationId,
      videoId: generationId,
      status: renderResult.status ?? "completed",
      coinsCharged: false,
      paidGenerationStarted: false,
    });
  } catch (error) {
    console.error("video-studio-enqueue failed:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "Could not enqueue Video Studio job." }, 500);
  }
});
