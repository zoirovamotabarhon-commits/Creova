import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const VIDEO_GENERATION_ENABLED = Deno.env.get("VIDEO_GENERATION_ENABLED") === "true";
const CONFIGURED_VIDEO_MODEL = Deno.env.get("GEMINI_VIDEO_MODEL") ?? "";
const SUPPORTED_VIDEO_MODELS = [
  "gemini-omni-1.2-flash",
  "gemini-omni-1.1-flash-preview",
  "gemini-omni-flash-preview",
];
const GEMINI_VIDEO_MODEL = SUPPORTED_VIDEO_MODELS.includes(CONFIGURED_VIDEO_MODEL)
  ? CONFIGURED_VIDEO_MODEL
  : "gemini-omni-1.2-flash";
const GEMINI_INTERACTIONS_URL =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SUPABASE_SECRET_KEY") ??
  "";
const VIDEO_BUCKET = "videos";
const SIGNED_URL_SECONDS = 60 * 60;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

type JsonObject = Record<string, unknown>;
type AspectRatio = "16:9" | "9:16";

function json(body: JsonObject, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

function admin(): any {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function requireUser(req: Request) {
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return null;

  const token = authorization.slice(7).trim();
  if (!token) return null;

  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

async function getGeneration(
  generationId: string,
  userId: string,
) {
  const { data, error } = await admin()
    .from("generation_history")
    .select("*")
    .eq("id", generationId)
    .eq("user_id", userId)
    .eq("type", "video")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("Video generation not found.");
  return data;
}

async function updateGeneration(
  generationId: string,
  userId: string,
  status: "processing" | "completed" | "failed",
  fields: {
    resultUrl?: string;
    errorMessage?: string;
    metadata?: JsonObject;
  } = {},
) {
  const current = await getGeneration(generationId, userId);

  if (current.status === "completed" || current.status === "failed") {
    if (current.status === status) return current;
    throw new Error("Video generation is already finished.");
  }

  const currentMetadata =
    current.metadata && typeof current.metadata === "object"
      ? current.metadata as JsonObject
      : {};

  const patch: JsonObject = {
    status,
    updated_at: new Date().toISOString(),
    metadata: {
      ...currentMetadata,
      ...(fields.metadata ?? {}),
    },
  };

  if (status === "processing" && !current.started_at) {
    patch.started_at = new Date().toISOString();
  }

  if (status === "completed" || status === "failed") {
    patch.completed_at = new Date().toISOString();
  }

  if (fields.resultUrl !== undefined) {
    patch.result_url = fields.resultUrl;
  }

  if (fields.errorMessage !== undefined) {
    patch.error_message = fields.errorMessage;
  }

  const { data, error } = await admin()
    .from("generation_history")
    .update(patch)
    .eq("id", generationId)
    .eq("user_id", userId)
    .eq("status", current.status)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    const latest = await getGeneration(generationId, userId);
    if (latest.status === status) return latest;
    throw new Error("Video generation state changed. Please refresh.");
  }

  return data;
}

async function geminiRequest(
  url: string,
  init: RequestInit,
) {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is not configured in Supabase secrets.");
  }

  const headers = new Headers(init.headers);
  headers.set("x-goog-api-key", GEMINI_API_KEY);
  headers.set("Content-Type", "application/json");
  headers.set("Api-Revision", "2026-05-20");

  return fetch(url, { ...init, headers });
}

async function readJson(response: Response): Promise<JsonObject> {
  const raw = await response.text();
  if (!raw) return {};

  try {
    return JSON.parse(raw) as JsonObject;
  } catch {
    return { raw };
  }
}

function getErrorMessage(data: JsonObject, fallback: string) {
  const error = data.error;
  if (error && typeof error === "object") {
    const message = (error as JsonObject).message;
    if (typeof message === "string" && message.trim()) return message;
  }

  if (typeof data.message === "string" && data.message.trim()) {
    return data.message;
  }

  if (typeof data.raw === "string" && data.raw.trim()) {
    return data.raw;
  }

  return fallback;
}

function isAspectRatio(value: unknown): value is AspectRatio {
  return value === "16:9" || value === "9:16";
}

function getDuration(value: unknown): number {
  const duration = Number(value);
  if (!Number.isInteger(duration) || duration < 3 || duration > 15) {
    throw new Error(
      "This video model supports clip lengths from 3 to 15 seconds per generation. A 30-minute export requires the separate multi-clip render worker.",
    );
  }
  return duration;
}

async function createInteraction(
  prompt: string,
  durationSeconds: number,
  aspectRatio: AspectRatio,
) {
  const response = await geminiRequest(GEMINI_INTERACTIONS_URL, {
    method: "POST",
    body: JSON.stringify({
      model: GEMINI_VIDEO_MODEL,
      input: [{ type: "text", text: prompt }],
      background: true,
      response_format: {
        type: "video",
        duration: String(durationSeconds) + "s",
        resolution: "720p",
        aspect_ratio: aspectRatio,
      },
    }),
  });

  const data = await readJson(response);

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Gemini video request failed (" + response.status + ").",
      ),
    );
  }

  const interactionId =
    typeof data.id === "string" ? data.id.trim() : "";

  if (!interactionId) {
    throw new Error("Gemini did not return an interaction ID.");
  }

  return {
    interactionId,
    status: typeof data.status === "string" ? data.status : "in_progress",
  };
}

async function getInteraction(interactionId: string) {
  const response = await geminiRequest(
    GEMINI_INTERACTIONS_URL + "/" + encodeURIComponent(interactionId),
    { method: "GET" },
  );

  const data = await readJson(response);

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Unable to check Gemini interaction (" + response.status + ").",
      ),
    );
  }

  return data;
}

function extractVideoContent(interaction: JsonObject) {
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];

  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    const stepObject = step as JsonObject;
    if (stepObject.type !== "model_output") continue;

    const contents = Array.isArray(stepObject.content)
      ? stepObject.content
      : [];

    for (const item of contents) {
      if (!item || typeof item !== "object") continue;
      const content = item as JsonObject;

      if (
        content.type === "video" &&
        typeof content.data === "string" &&
        content.data.length > 0
      ) {
        return {
          base64: content.data,
          mimeType:
            typeof content.mime_type === "string"
              ? content.mime_type
              : "video/mp4",
        };
      }
    }
  }

  return null;
}

const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

function decodeBase64(value: string): Uint8Array {
  if (!value || value.length > Math.ceil(MAX_VIDEO_BYTES * 4 / 3) + 16) {
    throw new Error("Generated video exceeds the 100 MB upload limit.");
  }
  const binary = atob(value);
  if (binary.length > MAX_VIDEO_BYTES) {
    throw new Error("Generated video exceeds the 100 MB upload limit.");
  }
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

async function ensureVideoBucket() {
  const client = admin();
  const { data, error } = await client.storage.listBuckets();

  if (error) throw new Error(error.message);
  if (data?.some((bucket: { name: string }) => bucket.name === VIDEO_BUCKET)) return;

  const { error: createError } = await client.storage.createBucket(
    VIDEO_BUCKET,
    {
      public: false,
      allowedMimeTypes: ["video/mp4", "video/webm"],
      fileSizeLimit: 100 * 1024 * 1024,
    },
  );

  if (
    createError &&
    !createError.message.toLowerCase().includes("already exists")
  ) {
    throw new Error(createError.message);
  }
}

async function saveVideo(
  userId: string,
  generationId: string,
  interactionId: string,
  videoBase64: string,
  mimeType: string,
) {
  const bytes = decodeBase64(videoBase64);

  if (bytes.length === 0) {
    throw new Error("Gemini returned an empty video.");
  }

  const normalizedMime =
    mimeType.toLowerCase().includes("webm")
      ? "video/webm"
      : "video/mp4";

  await ensureVideoBucket();

  const extension = normalizedMime === "video/webm" ? "webm" : "mp4";
  const storagePath = userId + "/" + generationId + "." + extension;

  const { error: uploadError } = await admin()
    .storage
    .from(VIDEO_BUCKET)
    .upload(storagePath, bytes, {
      contentType: normalizedMime,
      upsert: true,
    });

  if (uploadError) {
    throw new Error("Video upload failed: " + uploadError.message);
  }

  const { data, error } = await admin()
    .storage
    .from(VIDEO_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_SECONDS);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Unable to create video download URL.");
  }

  return {
    storagePath,
    videoUrl: data.signedUrl,
    mimeType: normalizedMime,
    interactionId,
  };
}

async function createSignedVideoUrl(storagePath: string) {
  const { data, error } = await admin()
    .storage
    .from(VIDEO_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_SECONDS);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Unable to refresh video URL.");
  }

  return data.signedUrl;
}

async function refundFailedVideoGeneration(
  userId: string,
  generationId: string,
  errorMessage: string,
) {
  const supabase = admin();
  const current = await getGeneration(generationId, userId);
  if (current.status === "completed") return;

  if (current.status !== "failed" && current.status !== "cancelled") {
    await updateGeneration(generationId, userId, "failed", { errorMessage });
  }

  const { data: debit, error: debitError } = await supabase
    .from("coin_transactions")
    .select("amount")
    .eq("user_id", userId)
    .eq("reference_id", generationId)
    .eq("transaction_type", "debit")
    .eq("reason", "generation")
    .maybeSingle();
  if (debitError) throw debitError;
  if (!debit) return;

  const amount = Math.abs(Number(debit.amount));
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Original video generation charge is invalid; refund was not issued.");
  }

  const { error: refundError } = await (supabase.rpc as any)("change_wallet_balance", {
    p_user_id: userId,
    p_amount: amount,
    p_transaction_type: "credit",
    p_reason: "refund",
    p_reference_id: generationId,
    p_description: "Automatic refund for failed video generation",
    p_metadata: { generation_id: generationId, source: "video-generate" },
  });
  if (refundError) throw refundError;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return json({ success: false, error: "Method not allowed." }, 405);
  }

  let generationId = "";
  let userId = "";

  try {
    const user = await requireUser(req);
    if (!user) {
      return json({ success: false, error: "Authentication required." }, 401);
    }

    userId = user.id;

    const body = await req.json() as JsonObject;
    const action = typeof body.action === "string" ? body.action.trim() : "";
    generationId =
      typeof body.generationId === "string"
        ? body.generationId.trim()
        : "";

    if (!generationId) {
      return json({ success: false, error: "Generation ID is required." }, 400);
    }

    if (!GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured in Supabase secrets.");
    }

    const generation = await getGeneration(generationId, userId);
    const metadata =
      generation.metadata && typeof generation.metadata === "object"
        ? generation.metadata as JsonObject
        : {};

    if (action === "create") {
      if (!VIDEO_GENERATION_ENABLED) {
        return json({
          success: false,
          error: "Paid video generation is disabled until its per-video cost limit is approved and configured.",
          paidGenerationStarted: false,
        }, 503);
      }

      if (generation.status !== "queued") {
        return json({
          success: false,
          error: "This video generation has already been started.",
          status: generation.status,
        }, 409);
      }

      const prompt =
        typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        return json({ success: false, error: "Video prompt is required." }, 400);
      }
      if (prompt.length > 10000) {
        return json({ success: false, error: "Video prompt is too long." }, 400);
      }

      const durationSeconds = getDuration(body.durationSeconds ?? 8);
      const billedDurationSeconds = Number(metadata.durationSeconds);
      const expectedCoinCost = Math.ceil((durationSeconds * 650) / 60);
      if (
        billedDurationSeconds !== durationSeconds ||
        Number(metadata.coinCost) !== expectedCoinCost ||
        metadata.pricingVersion !== "video-650-per-minute-v1"
      ) {
        return json({
          success: false,
          error: "The requested video duration does not match the server-calculated coin charge. Please create a new video request.",
          paidGenerationStarted: false,
        }, 409);
      }

      const aspectRatioValue = body.aspectRatio ?? "16:9";
      if (!isAspectRatio(aspectRatioValue)) {
        return json({
          success: false,
          error: "Unsupported aspect ratio. Choose 16:9 or 9:16.",
        }, 400);
      }

      await updateGeneration(generationId, userId, "processing", {
        metadata: {
          durationSeconds,
          aspectRatio: aspectRatioValue,
          provider: "gemini",
          model: GEMINI_VIDEO_MODEL,
        },
      });

      const created = await createInteraction(
        prompt,
        durationSeconds,
        aspectRatioValue,
      );

      const current = await getGeneration(generationId, userId);
      const currentMetadata =
        current.metadata && typeof current.metadata === "object"
          ? current.metadata as JsonObject
          : {};

      const { error: metadataError } = await admin()
        .from("generation_history")
        .update({
          metadata: {
            ...currentMetadata,
            interactionId: created.interactionId,
            provider: "gemini",
            model: GEMINI_VIDEO_MODEL,
          },
        })
        .eq("id", generationId)
        .eq("user_id", userId);

      if (metadataError) {
        throw new Error("Could not save Gemini interaction ID: " + metadataError.message);
      }

      return json({
        success: true,
        generationId,
        videoId: created.interactionId,
        status: "processing",
        progress: 0,
        durationSeconds,
        aspectRatio: aspectRatioValue,
        model: GEMINI_VIDEO_MODEL,
      });
    }

    if (action === "status") {
      const interactionId =
        typeof metadata.interactionId === "string"
          ? metadata.interactionId
          : "";

      if (!interactionId) {
        return json({
          success: false,
          error: "Gemini interaction ID is missing from this generation.",
        }, 409);
      }

      if (
        typeof body.videoId === "string" &&
        body.videoId.trim() !== interactionId
      ) {
        return json({ success: false, error: "Video ID does not match this generation." }, 403);
      }

      if (generation.status === "completed") {
        const storagePath =
          typeof metadata.storagePath === "string"
            ? metadata.storagePath
            : "";

        if (!storagePath) {
          return json({
            success: false,
            error: "Completed video is missing its storage path.",
          }, 500);
        }

        const videoUrl = await createSignedVideoUrl(storagePath);
        return json({
          success: true,
          generationId,
          videoId: interactionId,
          videoUrl,
          status: "completed",
          progress: 100,
        });
      }

      if (generation.status === "failed") {
        return json({
          success: false,
          generationId,
          videoId: interactionId,
          status: "failed",
          progress: 0,
          error: generation.error_message ?? "Video generation failed.",
        });
      }

      const interaction = await getInteraction(interactionId);
      const interactionStatus =
        typeof interaction.status === "string"
          ? interaction.status
          : "in_progress";

      if (interactionStatus === "failed" || interactionStatus === "cancelled") {
        const message = getErrorMessage(
          interaction,
          "Gemini video generation failed.",
        );

        await updateGeneration(generationId, userId, "failed", {
          errorMessage: message,
          metadata: {
            interactionId,
            provider: "gemini",
            model: GEMINI_VIDEO_MODEL,
          },
        });
        await refundFailedVideoGeneration(userId, generationId, message);

        return json({
          success: false,
          generationId,
          videoId: interactionId,
          status: "failed",
          progress: 0,
          error: message,
        });
      }

      if (interactionStatus !== "completed") {
        return json({
          success: true,
          generationId,
          videoId: interactionId,
          status: "processing",
          progress: 50,
        });
      }

      const videoContent = extractVideoContent(interaction);
      if (!videoContent) {
        throw new Error(
          "Gemini interaction completed but returned no video data.",
        );
      }

      const saved = await saveVideo(
        userId,
        generationId,
        interactionId,
        videoContent.base64,
        videoContent.mimeType,
      );

      await updateGeneration(generationId, userId, "completed", {
        resultUrl: saved.videoUrl,
        metadata: {
          interactionId,
          storageBucket: VIDEO_BUCKET,
          storagePath: saved.storagePath,
          mimeType: saved.mimeType,
          provider: "gemini",
          model: GEMINI_VIDEO_MODEL,
        },
      });

      return json({
        success: true,
        generationId,
        videoId: interactionId,
        videoUrl: saved.videoUrl,
        status: "completed",
        progress: 100,
      });
    }

    return json({
      success: false,
      error: "Unknown action. Use 'create' or 'status'.",
    }, 400);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Video generation failed.";

    if (generationId && userId) {
      try {
        await refundFailedVideoGeneration(userId, generationId, message);
      } catch (updateError) {
        console.error("Failed to record video error:", updateError);
      }
    }

    console.error("video-generate error:", error);
    return json({
      success: false,
      generationId: generationId || undefined,
      error: message,
    }, 500);
  }
});
