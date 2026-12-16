import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const ENABLED = Deno.env.get("SPEECH_TO_TEXT_ENABLED") === "true";
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MIME_TYPES = new Set(["audio/wav", "audio/mpeg", "audio/mp3", "audio/mp4", "audio/m4a", "audio/aac", "audio/ogg", "audio/webm", "audio/flac"]);
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

function decodeBase64(value: string): Uint8Array {
  const clean = value.replace(/^data:[^;]+;base64,/i, "").replace(/\s/g, "");
  if (!clean || clean.length > Math.ceil(MAX_AUDIO_BYTES * 4 / 3) + 8) throw new Error("Audio is empty or exceeds the 15 MB limit.");
  let binary: string;
  try { binary = atob(clean); } catch { throw new Error("Audio must be valid base64 data."); }
  if (binary.length > MAX_AUDIO_BYTES) throw new Error("Audio exceeds the 15 MB limit.");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  try {
    if (!URL || !SERVICE_KEY) return json({ success: false, error: "Supabase server configuration is missing." }, 500);
    if (!ENABLED) return json({ success: false, error: "Speech-to-text is disabled until its usage and billing limits are configured." }, 503);
    if (!GEMINI_KEY) return json({ success: false, error: "GEMINI_API_KEY is not configured." }, 500);

    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required." }, 401);
    const supabase = createClient(URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: auth, error: authError } = await supabase.auth.getUser(authorization.slice(7).trim());
    if (authError || !auth.user) return json({ success: false, error: "Invalid or expired session." }, 401);

    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const audioBase64 = typeof body?.audioBase64 === "string" ? body.audioBase64 : "";
    const mimeType = typeof body?.mimeType === "string" ? body.mimeType.split(";")[0].toLowerCase() : "audio/wav";
    const language = typeof body?.language === "string" ? body.language.trim().slice(0, 40) : "";
    const context = typeof body?.context === "string" ? body.context.trim().slice(0, 2000) : "";
    if (!MIME_TYPES.has(mimeType)) return json({ success: false, error: "Unsupported audio MIME type." }, 400);
    if (!audioBase64) return json({ success: false, error: "audioBase64 is required." }, 400);
    const bytes = decodeBase64(audioBase64);
    const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
    const encoded = btoa(binary);
    const prompt = [
      "Transcribe the supplied audio verbatim and align each spoken phrase to the audio timeline.",
      "Return one JSON object only, without markdown, with this exact shape: {\\"transcript\\": string, \\"cues\\": [{\\"startMs\\": integer, \\"endMs\\": integer, \\"text\\": string}]}",
      "Cue times must be milliseconds from the start of the supplied audio. Cues must be chronological, non-overlapping, and cover spoken phrases without adding invented speech.",
      "Keep each cue short enough for readable subtitles (normally 2–8 seconds). Do not create cues for silence.",
      language ? "Audio language: " + language + ". Preserve the original language." : "Detect the spoken language automatically.",
      context ? "Context: " + context : "",
      "Preserve speaker turns with simple labels when multiple speakers are clearly audible.",
      "Use punctuation naturally. Do not invent inaudible words.",
    ].filter(Boolean).join("\n");

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      signal: AbortSignal.timeout(55_000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType, data: encoded } },
        ] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 8192 },
      }),
    });
    const result = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) {
      const detail = (result.error && typeof result.error === "object" && "message" in result.error)
        ? String((result.error as { message: unknown }).message) : "Gemini transcription request failed.";
      return json({ success: false, error: detail }, response.status === 429 ? 429 : 502);
    }
    const candidates = Array.isArray(result.candidates) ? result.candidates : [];
    const first = candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const modelText = parts.map((part) => part && typeof part === "object" && "text" in part ? String((part as { text: unknown }).text) : "").join("").trim();
    if (!modelText) return json({ success: false, error: "The model returned an empty transcript." }, 502);

    let transcript = modelText;
    let cues: Array<{ startMs: number; endMs: number; text: string }> = [];
    const cleaned = modelText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      if (typeof parsed.transcript === "string") transcript = parsed.transcript.trim();
      if (Array.isArray(parsed.cues)) {
        cues = parsed.cues.filter((cue): cue is { startMs: number; endMs: number; text: string } =>
          Boolean(cue && typeof cue === "object" &&
            Number.isInteger((cue as Record<string, unknown>).startMs) &&
            Number.isInteger((cue as Record<string, unknown>).endMs) &&
            Number((cue as Record<string, unknown>).startMs) >= 0 &&
            Number((cue as Record<string, unknown>).endMs) > Number((cue as Record<string, unknown>).startMs) &&
            typeof (cue as Record<string, unknown>).text === "string" &&
            String((cue as Record<string, unknown>).text).trim().length > 0)
        ).slice(0, 5000);
      }
    } catch {
      // Preserve compatibility with plain-text model responses; callers can
      // distinguish transcript-only output from a timed subtitle track.
    }
    if (!transcript) return json({ success: false, error: "The model returned an empty transcript." }, 502);
    const durationMs = Number(body?.audioDurationMs);
    if (Number.isFinite(durationMs) && durationMs > 0) {
      cues = cues.filter((cue) => cue.endMs <= durationMs);
    }
    return json({
      success: true,
      transcript,
      cues,
      timedSubtitlesAvailable: cues.length > 0,
      mimeType,
      bytes: bytes.length,
      model: "gemini-3.8-flash",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Speech-to-text failed.";
    const status = /15 MB|base64|empty|MIME/i.test(message) ? 400 : 500;
    console.error("speech-to-text failed:", message);
    return json({ success: false, error: message }, status);
  }
});
