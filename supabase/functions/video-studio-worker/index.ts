import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const CONFIGURED_MODEL = Deno.env.get("GEMINI_VIDEO_MODEL") ?? "";
const SUPPORTED_MODELS = ["gemini-omni-1.2-flash", "gemini-omni-1.1-flash-preview", "gemini-omni-flash-preview"];
const GEMINI_MODEL = SUPPORTED_MODELS.includes(CONFIGURED_MODEL) ? CONFIGURED_MODEL : "gemini-omni-1.2-flash";
const ENABLED = Deno.env.get("VIDEO_STUDIO_ENABLED") === "true";
const RENDERER_URL = Deno.env.get("VIDEO_RENDERER_URL") ?? "";
const RENDERER_SECRET = Deno.env.get("VIDEO_RENDERER_SECRET") ?? "";
const BUCKET = "videos";
const INTERACTIONS = "https://generativelanguage.googleapis.com/v1beta/interactions";
const headers = { "Content-Type": "application/json" };
type Obj = Record<string, unknown>;
const reply = (body: Obj, status = 200) => new Response(JSON.stringify(body), { status, headers });
const admin = () => createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

async function gemini(path: string, init: RequestInit) {
  if (!GEMINI_KEY) throw new Error("GEMINI_API_KEY is not configured.");
  const response = await fetch(INTERACTIONS + path, {
    ...init,
    headers: { "x-goog-api-key": GEMINI_KEY, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const raw = await response.text();
  let data: Obj = {};
  try { data = raw ? JSON.parse(raw) as Obj : {}; } catch { data = { raw }; }
  if (!response.ok) {
    const e = data.error && typeof data.error === "object" ? (data.error as Obj).message : data.message;
    throw new Error(typeof e === "string" ? e : "Gemini request failed (" + response.status + ").");
  }
  return data;
}
function videoOutput(interaction: Obj) {
  for (const step of Array.isArray(interaction.steps) ? interaction.steps : []) {
    if (!step || typeof step !== "object") continue;
    const s = step as Obj;
    if (s.type !== "model_output") continue;
    for (const item of Array.isArray(s.content) ? s.content : []) {
      if (!item || typeof item !== "object") continue;
      const c = item as Obj;
      if (c.type !== "video") continue;
      const mime = typeof c.mime_type === "string" ? c.mime_type : "video/mp4";
      if (typeof c.data === "string" && c.data) return { data: c.data, mime };
      if (typeof c.uri === "string" && c.uri) return { uri: c.uri, mime };
    }
  }
  return null;
}
async function downloadVideoOutput(output: { data?: string; uri?: string; mime: string }) {
  if (output.data) return decodeBase64(output.data);
  if (!output.uri || !GEMINI_KEY) throw new Error("The completed video has no downloadable output.");
  const url = new URL(output.uri);
  if (url.protocol !== "https:" || url.hostname !== "generativelanguage.googleapis.com" ||
      !/^\/v1beta\/files\/[A-Za-z0-9_-]+:download$/.test(url.pathname)) {
    throw new Error("Gemini returned an unsupported video download URL.");
  }
  const response = await fetch(url, { headers: { "x-goog-api-key": GEMINI_KEY } });
  if (!response.ok) throw new Error("Gemini video download failed (" + response.status + ").");
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > 100 * 1024 * 1024) throw new Error("A generated clip exceeded the 100 MB limit.");
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (!buffer.length || buffer.length > 100 * 1024 * 1024) {
    throw new Error("A generated clip was empty or exceeded the 100 MB limit.");
  }
  return buffer;
}
async function assertRendererReady() {
  if (!GEMINI_KEY) throw new Error("GEMINI_API_KEY is not configured.");
  if (!RENDERER_URL || !RENDERER_SECRET) {
    throw new Error("VIDEO_RENDERER_URL and VIDEO_RENDERER_SECRET must be configured before any paid clip generation.");
  }
  const base = new URL(RENDERER_URL);
  if (base.protocol !== "https:" || base.username || base.password) {
    throw new Error("VIDEO_RENDERER_URL must be a valid HTTPS service URL.");
  }
  const response = await fetch(new URL("/health", base), { signal: AbortSignal.timeout(5000) });
  const health = await response.json().catch(() => ({})) as Obj;
  if (!response.ok || health.ok !== true || health.service !== "creova-video-renderer") {
    throw new Error("The CREOVA MP4 renderer health check did not pass.");
  }
}
function decodeBase64(value: string) {
  if (value.length > 140_000_000) throw new Error("A generated clip exceeded the 100 MB limit.");
  const binary = atob(value);
  if (binary.length > 100 * 1024 * 1024) throw new Error("A generated clip exceeded the 100 MB limit.");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function refundOnce(userId: string, generationId: string) {
  const db = admin();
  const { data: debits, error: debitError } = await db.from("coin_transactions")
    .select("amount").eq("user_id", userId).eq("reference_id", generationId)
    .eq("transaction_type", "debit").eq("reason", "generation").limit(1);
  if (debitError) throw debitError;
  if (!debits?.length) return;
  const { data: refunds, error: refundCheckError } = await db.from("coin_transactions")
    .select("id").eq("user_id", userId).eq("reference_id", generationId)
    .eq("transaction_type", "credit").eq("reason", "refund").limit(1);
  if (refundCheckError) throw refundCheckError;
  if (refunds?.length) return;
  const amount = Math.abs(Number(debits[0].amount));
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid original coin debit; refund skipped.");
  const { error } = await db.rpc("change_wallet_balance", {
    p_user_id: userId, p_amount: amount, p_transaction_type: "credit",
    p_reason: "refund", p_reference_id: generationId,
    p_description: "Automatic refund for failed Video Studio generation",
    p_metadata: { generation_id: generationId, source: "video-studio-worker" },
  });
  if (error) throw error;
}
async function failJob(job: Obj, clip: Obj | null, message: string) {
  const db = admin();
  if (clip && Number(clip.attempt_count) < Number(clip.max_attempts ?? 5)) {
    await db.from("video_studio_job_clips").update({
      status: "queued", provider_interaction_id: null, worker_id: null, locked_at: null, last_error: message.slice(0, 2000),
    }).eq("id", clip.id);
    return;
  }
  if (clip) {
    await db.from("video_studio_job_clips").update({
      status: "failed", worker_id: null, locked_at: null, last_error: message.slice(0, 2000),
    }).eq("id", clip.id);
  }
  await db.from("video_studio_jobs").update({
    status: "failed", last_error: message.slice(0, 2000), completed_at: new Date().toISOString(),
    worker_id: null, locked_at: null,
  }).eq("id", job.id);
  await db.from("generation_history").update({
    status: "failed", error_message: "Video Studio job failed: " + message.slice(0, 1500),
    completed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", job.generation_id).eq("user_id", job.user_id).in("status", ["queued", "processing"]);
  await refundOnce(String(job.user_id), String(job.generation_id));
}
async function signedClipUrl(path: string) {
  const { data, error } = await admin().storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "Could not sign a clip URL.");
  return data.signedUrl;
}
async function finishRender(job: Obj) {
  if (!RENDERER_URL || !RENDERER_SECRET) throw new Error("VIDEO_RENDERER_URL and VIDEO_RENDERER_SECRET are required for MP4 handoff.");
  const db = admin();
  const { data: clips, error } = await db.from("video_studio_job_clips")
    .select("clip_index,storage_path,duration_seconds,status")
    .eq("job_id", job.id).order("clip_index");
  if (error) throw error;
  if (!clips || clips.length !== Number(job.planned_clip_count) || clips.some((c: Obj) => c.status !== "completed" || typeof c.storage_path !== "string")) {
    throw new Error("The clip queue is not complete; renderer handoff was withheld.");
  }
  const urls = [];
  for (const clip of clips) urls.push({
    url: await signedClipUrl(String(clip.storage_path)),
    durationSeconds: Number(clip.duration_seconds),
  });
  const stored = job.render_manifest && typeof job.render_manifest === "object" ? job.render_manifest as Obj : {};
  const subtitles = stored.subtitles && typeof stored.subtitles === "object" ? stored.subtitles : { enabled: false, language: "uz", cues: [] };
  const manifest = {
    targetDurationSeconds: Number(job.target_duration_seconds),
    aspectRatio: String(job.aspect_ratio),
    clips: urls,
    subtitles,
  };
  const response = await fetch(new URL("/render", RENDERER_URL), {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + RENDERER_SECRET },
    body: JSON.stringify({ generationId: job.generation_id, userId: job.user_id, manifest }),
  });
  const raw = await response.text();
  let result: Obj = {};
  try { result = raw ? JSON.parse(raw) as Obj : {}; } catch { result = { raw }; }
  if (!response.ok || result.success !== true) {
    throw new Error(typeof result.error === "string" ? result.error : "Renderer handoff failed (" + response.status + ").");
  }
  const { data: completed, error: completionError } = await db.rpc("complete_video_studio_render", {
    p_job_id: job.id,
    p_worker_id: "edge-" + String(job.id),
    p_video_url: typeof result.videoUrl === "string" ? result.videoUrl : "",
  });
  if (completionError) throw completionError;
  if (completed !== true) throw new Error("Render lease was lost before completion could be committed.");
  const { error: manifestError } = await db.from("video_studio_jobs").update({
    render_manifest: { ...stored, finalStorageBucket: BUCKET, rendererResponse: result },
  }).eq("id", job.id).eq("status", "completed");
  if (manifestError) throw manifestError;
  return result;
}
async function tick() {
  const db = admin();
  const { error: reapError } = await db.rpc("reap_video_studio_jobs", { p_lease_seconds: 3600 });
  if (reapError) throw reapError;

  // Reconcile refunds for exhausted jobs. refundOnce checks the original debit and
  // an existing refund before changing the wallet, so repeated ticks are safe.
  const { data: failedJobs, error: failedJobsError } = await db.from("video_studio_jobs")
    .select("user_id,generation_id").eq("status", "failed").order("updated_at", { ascending: false }).limit(50);
  if (failedJobsError) throw failedJobsError;
  for (const failed of failedJobs ?? []) {
    await refundOnce(String(failed.user_id), String(failed.generation_id));
  }

  const { data: jobs, error: jobError } = await db.from("video_studio_jobs")
    .select("*").in("status", ["queued", "processing"]).order("created_at").limit(10);
  if (jobError) throw jobError;
  let job: Obj | undefined;
  let workerId = "";
  for (const candidate of jobs ?? []) {
    const candidateWorkerId = "edge-" + String(candidate.id);
    if (candidate.status === "queued" || candidate.worker_id !== candidateWorkerId) {
      const { data: leased, error: leaseError } = await db.rpc("claim_video_studio_job", {
        p_job_id: candidate.id, p_worker_id: candidateWorkerId, p_lease_seconds: 900,
      });
      if (leaseError) throw leaseError;
      const row = Array.isArray(leased) ? leased[0] as Obj | undefined : undefined;
      if (!row) continue;
      job = row;
      workerId = candidateWorkerId;
      break;
    }

    const { data: heartbeat, error: heartbeatError } = await db.rpc("heartbeat_video_studio_job", {
      p_job_id: candidate.id, p_worker_id: candidateWorkerId,
    });
    if (heartbeatError) throw heartbeatError;
    if (heartbeat === true) {
      job = candidate as Obj;
      workerId = candidateWorkerId;
      break;
    }
  }
  if (!job) return { state: jobs?.length ? "waiting_for_job_lease" : "idle" };

  const { data: generation, error: genError } = await db.from("generation_history")
    .select("id,user_id,status,metadata").eq("id", job.generation_id).eq("user_id", job.user_id).maybeSingle();
  if (genError) throw genError;
  if (!generation) {
    await db.from("video_studio_jobs").update({
      status: "failed", last_error: "Generation record is missing.", completed_at: new Date().toISOString(),
      worker_id: null, locked_at: null,
    }).eq("id", job.id);
    // The generation row may have been deleted independently; still reconcile
    // any original debit using the durable user/generation identifiers on job.
    await refundOnce(String(job.user_id), String(job.generation_id));
    return { state: "job_failed", jobId: job.id, error: "Generation record is missing; any original debit was reconciled." };
  }
  if (generation.status === "completed") {
    await db.from("video_studio_jobs").update({
      status: "completed", completed_at: new Date().toISOString(),
      worker_id: null, locked_at: null,
    }).eq("id", job.id);
    return { state: "generation_already_completed", jobId: job.id };
  }
  if (generation.status === "failed" || generation.status === "cancelled") {
    await failJob(job, null, "Generation was already marked " + generation.status + ".");
    return { state: "job_failed", jobId: job.id };
  }
  if (generation.status !== "queued" && generation.status !== "processing") {
    await failJob(job, null, "Generation has an unsupported status.");
    return { state: "job_failed", jobId: job.id };
  }
  const { data: claimed, error: claimError } = await db.rpc("claim_video_studio_clip", {
    p_job_id: job.id, p_worker_id: workerId, p_lease_seconds: 300,
  });
  if (claimError) throw claimError;
  const clip = Array.isArray(claimed) ? claimed[0] as Obj | undefined : undefined;
  if (clip) {
    try {
      const duration = Number(clip.duration_seconds);
      const finalAspect = String(job.aspect_ratio);
      // Gemini Omni supports 16:9 and 9:16 source clips. For a square export,
      // generate a landscape source and let FFmpeg pad it onto a 1:1 canvas.
      const providerAspect = finalAspect === "1:1" ? "16:9" : finalAspect;
      const providerPrompt = finalAspect === "1:1"
        ? String(clip.prompt).replace(
            "Aspect ratio: 1:1.",
            "Source aspect ratio: 16:9. Keep the main subject centered in a square-safe composition; the final renderer will fit it to a 1:1 canvas."
          )
        : String(clip.prompt);
      if (typeof clip.provider_interaction_id !== "string" || !clip.provider_interaction_id) {
        const created = await gemini("", { method: "POST", body: JSON.stringify({
          model: GEMINI_MODEL, input: [{ type: "text", text: providerPrompt }],
          background: true,
          generation_config: { video_config: { task: "text_to_video" } },
          response_format: { type: "video", delivery: "uri", duration: String(duration) + "s", resolution: "720p", aspect_ratio: providerAspect },
        }) });
        if (typeof created.id !== "string" || !created.id) throw new Error("Gemini returned no interaction ID.");
        await db.from("video_studio_job_clips").update({
          provider_interaction_id: created.id, status: "queued", worker_id: null, locked_at: null, last_error: null,
        }).eq("id", clip.id);
        return { state: "clip_submitted", jobId: job.id, clipIndex: clip.clip_index, providerInteractionId: created.id };
      }
      const interaction = await gemini("/" + encodeURIComponent(clip.provider_interaction_id), { method: "GET" });
      const status = String(interaction.status ?? "in_progress");
      if (status === "failed" || status === "cancelled") {
        const details = Array.isArray(interaction.errors)
          ? interaction.errors.map((item: unknown) => {
              if (!item || typeof item !== "object") return "";
              const value = item as Obj;
              return [value.code, value.message].filter((part) => typeof part === "string").join(": ");
            }).filter(Boolean).join("; ")
          : "";
        throw new Error("Video provider reported " + status + (details ? ": " + details : "."));
      }
      if (status !== "completed") {
        await db.from("video_studio_job_clips").update({ status: "queued", worker_id: null, locked_at: null }).eq("id", clip.id);
        return { state: "clip_pending", jobId: job.id, clipIndex: clip.clip_index };
      }
      const output = videoOutput(interaction);
      if (!output) throw new Error("Completed provider interaction contained no video output.");
      const bytes = await downloadVideoOutput(output);
      const objectPath = String(job.user_id) + "/" + String(job.generation_id) + "/clips/" + String(clip.clip_index).padStart(2, "0") + ".mp4";
      const { error: uploadError } = await db.storage.from(BUCKET).upload(objectPath, bytes, {
        contentType: output.mime.toLowerCase().includes("webm") ? "video/webm" : "video/mp4",
        upsert: true,
      });
      if (uploadError) throw uploadError;
      const { error: updateError } = await db.from("video_studio_job_clips").update({
        status: "completed", storage_path: objectPath, worker_id: null, locked_at: null, last_error: null,
      }).eq("id", clip.id);
      if (updateError) throw updateError;
      const { error: countError } = await db.from("video_studio_jobs").update({
        completed_clip_count: Number(job.completed_clip_count ?? 0) + 1,
      }).eq("id", job.id);
      if (countError) throw countError;
      return { state: "clip_completed", jobId: job.id, clipIndex: clip.clip_index };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Clip generation failed.";
      await failJob(job, clip, message);
      return { state: "clip_retry_or_failed", jobId: job.id, clipIndex: clip.clip_index, error: message };
    }
  }
  const { data: allClips, error: allError } = await db.from("video_studio_job_clips")
    .select("status").eq("job_id", job.id);
  if (allError) throw allError;
  const complete = (allClips ?? []).filter((c: Obj) => c.status === "completed").length;
  const failed = (allClips ?? []).some((c: Obj) => c.status === "failed");
  if (failed) {
    await failJob(job, null, "One or more source clips exhausted their retry limit.");
    return { state: "job_failed", jobId: job.id };
  }
  if (complete === Number(job.planned_clip_count)) {
    const { data: renderClaimed, error: renderClaimError } = await db.rpc("claim_video_studio_render", {
      p_job_id: job.id, p_worker_id: workerId, p_lease_seconds: 3600,
    });
    if (renderClaimError) throw renderClaimError;
    if (renderClaimed !== true) return { state: "waiting_for_render_lease", jobId: job.id };
    try {
      const finalPath = String(job.user_id) + "/" + String(job.generation_id) + "/final.mp4";
      const { data: existingFiles, error: existingFilesError } = await db.storage
        .from(BUCKET)
        .list(String(job.user_id) + "/" + String(job.generation_id), { limit: 100, search: "final.mp4" });
      if (existingFilesError) throw existingFilesError;
      const existingFinal = (existingFiles ?? []).some((file) => file.name === "final.mp4");
      if (existingFinal) {
        // A previous renderer request may have completed after its caller timed
        // out. Reuse the uploaded final MP4 instead of paying to render it again.
        const { data: signed, error: signedError } = await db.storage.from(BUCKET).createSignedUrl(finalPath, 3600);
        if (signedError || !signed?.signedUrl) throw signedError ?? new Error("Could not sign the existing final MP4.");
        const { data: completed, error: completionError } = await db.rpc("complete_video_studio_render", {
          p_job_id: job.id, p_worker_id: workerId, p_video_url: signed.signedUrl,
        });
        if (completionError) throw completionError;
        if (completed !== true) throw new Error("Render lease was lost while recovering the existing final MP4.");
        return { state: "rendered_recovered", jobId: job.id, videoUrl: signed.signedUrl };
      }
      const result = await finishRender(job);
      return { state: "rendered", jobId: job.id, result };
    } catch (error) {
      // The renderer may still be working if the Edge Function timed out or
      // the network response was lost. Keep the render lease until expiry so a
      // second worker cannot start a duplicate expensive MP4 render.
      await db.from("video_studio_jobs").update({
        last_error: error instanceof Error ? error.message.slice(0, 2000) : "Renderer outcome is unknown.",
      }).eq("id", job.id).eq("render_worker_id", workerId);
      throw error;
    }
  }
  return { state: "waiting_for_clip_lease", jobId: job.id, completedClips: complete, plannedClips: job.planned_clip_count };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ success: false, error: "Method not allowed." }, 405);
  if (!SUPABASE_URL || !SERVICE_KEY) return reply({ success: false, error: "Worker database configuration is missing; no generation was started." }, 503);
  try {
    const suppliedSecret = req.headers.get("x-video-studio-worker-secret") ?? "";
    const { data: secretValid, error: secretError } = await admin().rpc(
      "verify_video_studio_worker_secret",
      { p_secret: suppliedSecret },
    );
    if (secretError) {
      console.error("Video Studio worker authentication lookup failed:", secretError.message);
      return reply({ success: false, error: "Worker authentication is unavailable." }, 503);
    }
    if (secretValid !== true) return reply({ success: false, error: "Unauthorized." }, 401);
    if (!ENABLED) return reply({ success: true, state: "disabled", message: "Video Studio worker is safely idle. Paid generation has not started." }, 200);
    // Fail closed before any provider request if the final MP4 renderer is not reachable.
    try {
      await assertRendererReady();
    } catch (readinessError) {
      const message = readinessError instanceof Error ? readinessError.message : "Video provider or renderer is not ready.";
      return reply({ success: false, state: "blocked", error: message, paidGenerationStarted: false }, 503);
    }
    const result = await tick();
    return reply({ success: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Video Studio worker failed.";
    console.error("video-studio-worker:", message);
    return reply({ success: false, error: message }, 500);
  }
});
