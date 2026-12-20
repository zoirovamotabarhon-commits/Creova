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

    // Clip generation provider has been removed. Keep the renderer service intact,
    // but do not create jobs, consume free-test attempts, or charge coins until a
    // replacement clip provider is configured and verified.
    return json({
      success: false,
      error: "Video generation is temporarily unavailable: Hugging Face has been removed. The Render MP4 renderer is retained and ready for completed clips.",
      paidGenerationStarted: false,
      coinsCharged: false,
    }, 503);
  } catch (error) {
    console.error("video-studio-enqueue failed:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "Could not enqueue Video Studio job." }, 500);
  }
});
