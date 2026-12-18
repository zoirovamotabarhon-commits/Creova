import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const GEMINI_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const HF_TOKEN = Deno.env.get("HF_TOKEN") ?? Deno.env.get("HUGGINGFACE_API_KEY") ?? "";
const HF_SPACE = "https://kingnish-wan2-2-fast.hf.space";
const HF_API = HF_SPACE + "/gradio_api";
const ENABLED = Deno.env.get("VIDEO_STUDIO_ENABLED") === "true";
const RENDERER_URL = "https://creova-video-renderer-91ja.onrender.com";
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
const HF_NEGATIVE_PROMPT = "low quality, blurry, static image, distorted anatomy, extra fingers, deformed face, watermark, text, logo, compression artifacts";
async function submitHfVideo(prompt: string, durationSeconds: number, aspectRatio: string) {
  if (!HF_TOKEN) throw new Error("Hugging Face token is not configured.");
  const height = aspectRatio === "9:16" ? 896 : aspectRatio === "1:1" ? 768 : 512;
  const width = aspectRatio === "9:16" ? 512 : aspectRatio === "1:1" ? 768 : 896;
  const duration = Math.max(1, Math.min(8, durationSeconds));
  const response = await fetch(HF_API + "/call/generate_video", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + HF_TOKEN },
    body: JSON.stringify({ data: [null, prompt, height, width, HF_NEGATIVE_PROMPT, duration, 0, 4, 42, true] }),
    signal: AbortSignal.timeout(20000),
  });
  const raw = await response.text();
  let data: Obj = {};
  try { data = raw ? JSON.parse(raw) as Obj : {}; } catch { data = { raw }; }
  if (!response.ok || typeof data.event_id !== "string" || !data.event_id) {
    const detail = typeof data.error === "string" ? data.error : "HTTP " + response.status;
    throw new Error("Hugging Face could not queue the video clip: " + detail);
  }
  return data.event_id;
}
async function pollHfVideo(eventId: string): Promise<{ state: "pending" } | { state: "completed"; data: unknown }> {
  const response = await fetch(HF_API + "/call/generate_video/" + encodeURIComponent(eventId), {
    headers: { Authorization: "Bearer " + HF_TOKEN, Accept: "text/event-stream" },
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok || !response.body) {
    throw new Error("Hugging Face clip status request failed (" + response.status + ").");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const event = frame.match(/^event:\s*(.+)$/m)?.[1]?.trim() ?? "";
        const payload = frame.split(/\r?\n/).filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim()).join("\n");
        if (event === "complete") {
          let data: unknown;
          try { data = JSON.parse(payload); } catch { throw new Error("Hugging Face returned an invalid completed-video response."); }
          return { state: "completed", data };
        }
        if (event === "error") throw new Error("Hugging Face video generation failed: " + payload.slice(0, 1000));
      }
    }
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return { state: "pending" };
    }
    throw error;
  } finally {
    try { await reader.cancel(); } catch { /* stream already closed */ }
  }
  return { state: "pending" };
}
function hfVideoFileData(value: unknown): { url: string; mime: string } {
  const outputs = Array.isArray(value) ? value : [value];
  let file: unknown = outputs[0];
  if (file && typeof file === "object" && "video" in file) file = (file as Obj).video;
  if (typeof file === "string") return { url: file, mime: "video/mp4" };
  if (!file || typeof file !== "object") throw new Error("Hugging Face completed without a video file.");
  const item = file as Obj;
  let rawUrl = typeof item.url === "string" ? item.url : "";
  if (!rawUrl && typeof item.path === "string") {
    rawUrl = HF_SPACE + "/gradio_api/file=" + encodeURIComponent(item.path);
  }
  if (!rawUrl) throw new Error("Hugging Face returned no downloadable video URL.");
  const url = new URL(rawUrl, HF_SPACE);
  if (url.protocol !== "https:" || url.host !== new URL(HF_SPACE).host) {
    throw new Error("Hugging Face returned an unexpected video download host.");
  }
  return { url: url.toString(), mime: typeof item.mime_type === "string" ? item.mime_type : "video/mp4" };
}
async function downloadHfVideoOutput(file: { url: string; mime: string }) {
  const response = await fetch(file.url, {
    headers: { Authorization: "Bearer " + HF_TOKEN },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error("Hugging Face video download failed (" + response.status + ").");
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > 100 * 1024 * 1024) throw new Error("A generated clip exceeded the 100 MB limit.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 100 * 1024 * 1024) throw new Error("Hugging Face returned an empty or oversized video.");
  return { bytes, mime: file.mime || response.headers.get("content-type") || "video/mp4" };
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
function assertWorkerConfigured() {
  if (!HF_TOKEN) throw new Error("HF_TOKEN or HUGGINGFACE_API_KEY is not configured.");
  if (!RENDERER_URL || !RENDERER_SECRET) {
    throw new Error("The CREOVA renderer URL or shared secret is not configured.");
  }
  const base = new URL(RENDERER_URL);
  if (base.protocol !== "https:" || base.username || base.password) {
    throw new Error("The CREOVA renderer URL must be a valid HTTPS service URL.");
  }
}
async function assertRendererReady() {
  assertWorkerConfigured();
  const response = await fetch(new URL("/ready", RENDERER_URL), {
    headers: { Authorization: "Bearer " + RENDERER_SECRET },
    signal: AbortSignal.timeout(15000),
  });
  const health = await response.json().catch(() => ({})) as Obj;
  if (!response.ok || health.ok !== true || health.authenticated !== true || health.service !== "creova-video-renderer") {
    throw new Error("The CREOVA MP4 renderer readiness/authentication check did not pass (" + response.status + ").");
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
  await assertRendererReady();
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
async function processClaimedClip(db: ReturnType<typeof admin>, job: Obj, clip: Obj) {
  try {
    const duration = Number(clip.duration_seconds);
    if (!Number.isFinite(duration) || duration < 1 || duration > 8) {
      throw new Error("Hugging Face Wan 2.2 source clips must be between 1 and 8 seconds.");
    }
    const providerAspect = String(job.aspect_ratio);
    const providerPrompt = String(clip.prompt);
    let bytes: Uint8Array;
    let mime = "video/mp4";
    const providerId = typeof clip.provider_interaction_id === "string" ? clip.provider_interaction_id : "";
    let activeProviderId = providerId;
    if (!activeProviderId) {
      const eventId = await submitHfVideo(providerPrompt, duration, providerAspect);
      activeProviderId = "hf:" + eventId;
      const { error: saveEventError } = await db.from("video_studio_job_clips").update({
        provider_interaction_id: activeProviderId, status: "processing", worker_id: String(clip.worker_id ?? ""), locked_at: new Date().toISOString(), last_error: null,
      }).eq("id", clip.id);
      if (saveEventError) throw saveEventError;
      // Submit and poll in the same worker invocation to reduce replica/session mismatch
      // on public Hugging Face Spaces between separate cron invocations.
    }
    if (activeProviderId.startsWith("hf:")) {
      const polled = await pollHfVideo(activeProviderId.slice(3));
      if (polled.state === "pending") {
        await db.from("video_studio_job_clips").update({ status: "queued", worker_id: null, locked_at: null }).eq("id", clip.id);
        return { state: "clip_pending", provider: "huggingface", jobId: job.id, clipIndex: clip.clip_index };
      }
      const file = hfVideoFileData(polled.data);
      const downloaded = await downloadHfVideoOutput(file);
      bytes = downloaded.bytes;
      mime = downloaded.mime;
    } else {
      // Backward compatibility: finish any legacy Gemini interactions already in flight.
      const interaction = await gemini("/" + encodeURIComponent(providerId), { method: "GET" });
      const status = String(interaction.status ?? "in_progress");
      if (status === "failed" || status === "cancelled") {
        const details = Array.isArray(interaction.errors)
          ? interaction.errors.map((item: unknown) => {
              if (!item || typeof item !== "object") return "";
              const value = item as Obj;
              return [value.code, value.message].filter((part) => typeof part === "string").join(": ");
            }).filter(Boolean).join("; ")
          : "";
        throw new Error("Legacy Gemini video reported " + status + (details ? ": " + details : "."));
      }
      if (status !== "completed") {
        await db.from("video_studio_job_clips").update({ status: "queued", worker_id: null, locked_at: null }).eq("id", clip.id);
        return { state: "clip_pending", provider: "legacy-gemini", jobId: job.id, clipIndex: clip.clip_index };
      }
      const output = videoOutput(interaction);
      if (!output) throw new Error("Completed legacy Gemini interaction contained no video output.");
      bytes = await downloadVideoOutput(output);
      mime = output.mime;
    }
    const objectPath = String(job.user_id) + "/" + String(job.generation_id) + "/clips/" + String(clip.clip_index).padStart(2, "0") + ".mp4";
    const { error: uploadError } = await db.storage.from(BUCKET).upload(objectPath, bytes, {
      contentType: mime.toLowerCase().includes("webm") ? "video/webm" : "video/mp4",
      upsert: true,
    });
    if (uploadError) throw uploadError;
    const { error: updateError } = await db.from("video_studio_job_clips").update({
      status: "completed", storage_path: objectPath, worker_id: null, locked_at: null, last_error: null,
    }).eq("id", clip.id);
    if (updateError) throw updateError;
    return { state: "clip_completed", jobId: job.id, clipIndex: clip.clip_index };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Clip generation failed.";
    // An empty Gradio error event is a provider-side failure with no actionable
    // transient detail. Do not burn the remaining free test quota retrying it.
    if (message.includes("Hugging Face video generation failed: null")) {
      await failJob(job, { ...clip, attempt_count: clip.max_attempts ?? 5 }, message);
    } else {
      await failJob(job, clip, message);
    }
    return { state: "clip_retry_or_failed", jobId: job.id, clipIndex: clip.clip_index, error: message };
  }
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
    if (!ENABLED) {
      const { data: testGeneration, error: testGenerationError } = await db.from("generation_history")
        .select("metadata").eq("id", candidate.generation_id).eq("user_id", candidate.user_id).maybeSingle();
      if (testGenerationError) throw testGenerationError;
      const testMetadata = testGeneration?.metadata && typeof testGeneration.metadata === "object"
        ? testGeneration.metadata as Obj
        : {};
      if (testMetadata.freeTestMode !== true) continue;
    }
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
  // Claim a small batch before processing so each cron tick can advance
  // several independent Hugging Face jobs without serially waiting on the Space.
  const claimedClips: Obj[] = [];
  for (let index = 0; index < 4; index++) {
    const { data: claimed, error: claimError } = await db.rpc("claim_video_studio_clip", {
      p_job_id: job.id, p_worker_id: workerId, p_lease_seconds: 300,
    });
    if (claimError) throw claimError;
    const clip = Array.isArray(claimed) ? claimed[0] as Obj | undefined : undefined;
    if (!clip) break;
    claimedClips.push(clip);
  }
  if (claimedClips.length) {
    const results = await Promise.all(claimedClips.map((clip) => processClaimedClip(db, job as Obj, clip)));
    const { count: completedCount, error: countError } = await db.from("video_studio_job_clips")
      .select("id", { count: "exact", head: true })
      .eq("job_id", job.id)
      .eq("status", "completed");
    if (countError) throw countError;
    const { error: updateCountError } = await db.from("video_studio_jobs")
      .update({ completed_clip_count: completedCount ?? 0 })
      .eq("id", job.id);
    if (updateCountError) throw updateCountError;
    return { state: "clip_batch_processed", jobId: job.id, batchSize: claimedClips.length, results };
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
    // Fail closed on missing secrets before touching the queue. Renderer health is
    // checked only at final handoff so a sleeping free Render instance cannot block
    // every Hugging Face clip submission/poll.
    try {
      assertWorkerConfigured();
    } catch (readinessError) {
      const message = readinessError instanceof Error ? readinessError.message : "Video provider or renderer is not configured.";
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
