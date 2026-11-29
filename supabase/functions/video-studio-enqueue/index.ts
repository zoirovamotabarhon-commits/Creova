import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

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
    if (!URL || !SERVICE_KEY) return json({ success: false, error: "Supabase server configuration is missing." }, 500);
    if (!ENABLED) return json({ success: false, error: "Video Studio long-form generation is temporarily disabled. No paid generation was started." }, 503);

    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required." }, 401);
    const client = admin();
    const { data: auth, error: authError } = await client.auth.getUser(authorization.slice(7).trim());
    if (authError || !auth.user) return json({ success: false, error: "Invalid or expired session." }, 401);

    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const generationId = typeof body?.generationId === "string" ? body.generationId.trim() : "";
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const duration = Number(body?.targetDurationSeconds);
    const aspect = body?.aspectRatio ?? "16:9";
    if (!/^[0-9a-f-]{36}$/i.test(generationId)) return json({ success: false, error: "A valid generationId is required." }, 400);
    if (!prompt || prompt.length > 10000) return json({ success: false, error: "Prompt must contain 1–10000 characters." }, 400);
    if (!Number.isInteger(duration) || duration < 1 || duration > 1800) return json({ success: false, error: "Video duration must be between 1 and 1800 seconds." }, 400);
    if (aspect !== "16:9" && aspect !== "9:16" && aspect !== "1:1") return json({ success: false, error: "Aspect ratio must be 16:9, 9:16 or 1:1." }, 400);

    const { data: generation, error: generationError } = await client
      .from("generation_history").select("id,status,metadata")
      .eq("id", generationId).eq("user_id", auth.user.id).eq("type", "video").maybeSingle();
    if (generationError) throw generationError;
    if (!generation) return json({ success: false, error: "Video generation record not found." }, 404);
    if (generation.status !== "queued") return json({ success: false, error: "This generation is not queued.", status: generation.status }, 409);

    const clipCount = Math.ceil(duration / 15);
    if (clipCount > 120) return json({ success: false, error: "A maximum of 120 clips is supported." }, 400);

    const { data: job, error: jobError } = await client.from("video_studio_jobs").insert({
      generation_id: generationId,
      user_id: auth.user.id,
      prompt,
      target_duration_seconds: duration,
      aspect_ratio: aspect,
      planned_clip_count: clipCount,
      status: "queued",
    }).select("id").single();
    if (jobError) {
      if (jobError.code === "23505") return json({ success: false, error: "A Video Studio job already exists for this generation." }, 409);
      throw jobError;
    }

    const clips = Array.from({ length: clipCount }, (_, index) => {
      const start = index * 15;
      const seconds = Math.min(15, duration - start);
      const end = start + seconds;
      return {
        job_id: job.id,
        clip_index: index,
        duration_seconds: seconds,
        status: "queued",
        prompt: [
          "Create one continuous-looking scene segment for the same film.",
          "Overall creative direction: " + prompt,
          "Segment " + (index + 1) + " of " + clipCount + ".",
          "This segment covers timeline " + start + "s to " + end + "s.",
          "Maintain consistent subjects, wardrobe, environment, lighting, color grade and camera language with adjacent segments.",
          "Do not add captions, titles, logos, borders or watermarks; final branding and subtitles are added by the renderer.",
          "Duration: exactly " + seconds + " seconds. Aspect ratio: " + aspect + ".",
        ].join("\n"),
      };
    });

    const { error: clipsError } = await client.from("video_studio_job_clips").insert(clips);
    if (clipsError) {
      await client.from("video_studio_jobs").delete().eq("id", job.id);
      throw clipsError;
    }

    const oldMetadata = generation.metadata && typeof generation.metadata === "object" ? generation.metadata : {};
    const { data: updatedGeneration, error: updateError } = await client.from("generation_history").update({
      status: "processing",
      started_at: new Date().toISOString(),
      metadata: { ...oldMetadata, videoStudioJobId: job.id, targetDurationSeconds: duration, plannedClipCount: clipCount, aspectRatio: aspect, orchestration: "queued" },
    }).eq("id", generationId).eq("user_id", auth.user.id).eq("status", "queued").select("id").maybeSingle();
    if (updateError || !updatedGeneration) {
      await client.from("video_studio_jobs").delete().eq("id", job.id);
      if (updateError) throw updateError;
      return json({ success: false, error: "Generation state changed while the job was being queued. Please refresh and retry." }, 409);
    }

    return json({ success: true, jobId: job.id, generationId, status: "queued", plannedClipCount: clipCount, targetDurationSeconds: duration, paidGenerationStarted: false });
  } catch (error) {
    console.error("video-studio-enqueue failed:", error);
    return json({ success: false, error: error instanceof Error ? error.message : "Could not enqueue Video Studio job." }, 500);
  }
});
