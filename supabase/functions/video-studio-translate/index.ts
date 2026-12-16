import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import {
  checkRateLimit,
  rateLimitResponse,
} from "../_shared/rateLimiter.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SUPABASE_SECRET_KEY") ??
  "";
const GOOGLE_TRANSLATE_API_KEY =
  Deno.env.get("GOOGLE_TRANSLATE_API_KEY") ?? "";
const TRANSLATION_ENABLED =
  Deno.env.get("VIDEO_STUDIO_TRANSLATION_ENABLED") === "true";

const LANGUAGES = new Set([
  "ar", "az", "bg", "bn", "cs", "da", "de", "el", "en", "es",
  "et", "fa", "fi", "fr", "he", "hi", "hr", "hu", "hy", "id",
  "it", "ja", "ka", "kk", "ko", "ky", "lt", "lv", "ms", "nl",
  "no", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sv", "sw",
  "tg", "th", "tr", "uk", "ur", "uz", "vi", "zh",
]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

type Cue = {
  startMs: number;
  endMs: number;
  text: string;
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

function getAdmin() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function getUser(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const token = authorization.slice(7).trim();
  if (!token) return null;

  const { data, error } = await getAdmin().auth.getUser(token);
  return error || !data.user ? null : data.user;
}

function isCue(value: unknown): value is Cue {
  if (!value || typeof value !== "object") return false;
  const cue = value as Record<string, unknown>;
  return Number.isFinite(cue.startMs) &&
    Number.isFinite(cue.endMs) &&
    Number(cue.startMs) >= 0 &&
    Number(cue.endMs) > Number(cue.startMs) &&
    typeof cue.text === "string" &&
    cue.text.trim().length > 0 &&
    cue.text.length <= 5000;
}

async function translateBatch(
  cues: Cue[],
  source: string | undefined,
  target: string,
): Promise<string[]> {
  const params = new URLSearchParams({ key: GOOGLE_TRANSLATE_API_KEY });
  const response = await fetch(
    "https://translation.googleapis.com/language/translate/v2?" + params,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        q: cues.map((cue) => cue.text),
        target,
        ...(source && source !== "auto" ? { source } : {}),
        format: "text",
      }),
    },
  );

  const result = await response.json().catch(() => ({})) as {
    data?: { translations?: Array<{ translatedText?: string }> };
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(
      result.error?.message ??
        "Google Cloud Translation request failed (" + response.status + ").",
    );
  }

  const translations = result.data?.translations;
  if (!Array.isArray(translations) || translations.length !== cues.length) {
    throw new Error("Translation provider returned an incomplete result.");
  }

  return translations.map((item) => {
    if (typeof item.translatedText !== "string") {
      throw new Error("Translation provider returned an invalid subtitle.");
    }
    return item.translatedText;
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed." }, 405);
  }

  try {
    if (!TRANSLATION_ENABLED) {
      return json({
        success: false,
        error: "Paid subtitle translation is disabled until its usage and billing limits are approved and configured.",
        paidTranslationStarted: false,
      }, 503);
    }

    if (!GOOGLE_TRANSLATE_API_KEY) {
      return json({
        success: false,
        error: "GOOGLE_TRANSLATE_API_KEY is not configured in Supabase secrets.",
      }, 503);
    }

    const user = await getUser(req);
    if (!user) {
      return json({ success: false, error: "Authentication required." }, 401);
    }

    const admin = getAdmin();
    const rate = await checkRateLimit(
      admin,
      user.id,
      "video-subtitle-translate",
      10,
      60,
    );
    if (!rate.allowed) return rateLimitResponse(rate);

    const body = await req.json() as Record<string, unknown>;
    const generationId =
      typeof body.generationId === "string" ? body.generationId.trim() : "";
    const sourceLanguage =
      typeof body.sourceLanguage === "string"
        ? body.sourceLanguage.trim().toLowerCase()
        : "auto";
    const targetLanguage =
      typeof body.targetLanguage === "string"
        ? body.targetLanguage.trim().toLowerCase()
        : "";
    const cues = body.cues;

    if (!generationId) {
      return json({ success: false, error: "Generation ID is required." }, 400);
    }
    if (sourceLanguage !== "auto" && !LANGUAGES.has(sourceLanguage)) {
      return json({ success: false, error: "Unsupported source language." }, 400);
    }
    if (!LANGUAGES.has(targetLanguage)) {
      return json({ success: false, error: "Unsupported target language." }, 400);
    }
    if (sourceLanguage === targetLanguage) {
      return json({ success: false, error: "Source and target languages must differ." }, 400);
    }
    if (!Array.isArray(cues) || cues.length === 0 || cues.length > 1000 ||
        !cues.every(isCue)) {
      return json({
        success: false,
        error: "Provide 1–1000 valid subtitle cues with startMs, endMs, and text.",
      }, 400);
    }

    const { data: generation, error: generationError } = await admin
      .from("generation_history")
      .select("id")
      .eq("id", generationId)
      .eq("user_id", user.id)
      .eq("type", "video")
      .maybeSingle();

    if (generationError) throw generationError;
    if (!generation) {
      return json({ success: false, error: "Video generation not found." }, 404);
    }

    const translated: string[] = [];
    for (let index = 0; index < cues.length; index += 100) {
      const batch = cues.slice(index, index + 100) as Cue[];
      translated.push(
        ...await translateBatch(
          batch,
          sourceLanguage,
          targetLanguage,
        ),
      );
    }

    const translatedCues = (cues as Cue[]).map((cue, index) => ({
      ...cue,
      text: translated[index],
    }));

    // Persist the translated, timestamp-preserving cues into the owning Studio
    // job so the queue worker can pass them to the final MP4 renderer.
    const { data: studioJob, error: studioJobError } = await admin
      .from("video_studio_jobs")
      .select("id,status,render_manifest")
      .eq("generation_id", generationId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (studioJobError) throw studioJobError;
    if (!studioJob) {
      return json({
        success: false,
        error: "Video Studio job not found; translated subtitles were not saved.",
      }, 404);
    }
    if (!["queued", "processing"].includes(String(studioJob.status))) {
      return json({
        success: false,
        error: "Subtitles can only be attached before the render is completed.",
      }, 409);
    }

    const existingManifest = studioJob.render_manifest &&
      typeof studioJob.render_manifest === "object" &&
      !Array.isArray(studioJob.render_manifest)
      ? studioJob.render_manifest as Record<string, unknown>
      : {};
    const style = body.subtitleStyle &&
      typeof body.subtitleStyle === "object" &&
      !Array.isArray(body.subtitleStyle)
      ? body.subtitleStyle
      : {};
    const nextManifest = {
      ...existingManifest,
      subtitles: {
        enabled: true,
        language: targetLanguage,
        sourceLanguage,
        cues: translatedCues,
        style,
      },
    };
    const { error: saveError } = await admin
      .from("video_studio_jobs")
      .update({ render_manifest: nextManifest })
      .eq("id", studioJob.id)
      .eq("user_id", user.id)
      .in("status", ["queued", "processing"]);
    if (saveError) throw saveError;

    return json({
      success: true,
      generationId,
      sourceLanguage,
      targetLanguage,
      translatedCues,
    });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Subtitle translation failed.";
    console.error("video-studio-translate error:", message);
    return json({ success: false, error: message }, 500);
  }
});
