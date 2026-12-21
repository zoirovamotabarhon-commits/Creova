import { invokeEdgeFunction } from "./edgeFunctions";
import { supabase } from "./supabase";
import type { SubtitleCue, SubtitleStyle, VideoSubtitleLanguage } from "./videoStudio/subtitles";
import {
  createGeneration,
  createGenerationId,
  getGeneration,
  recoverGeneration,
} from "./generation";

export type VideoAspectRatio = "16:9" | "9:16" | "1:1";

export interface VideoOptions {
  durationSeconds?: number;
  aspectRatio?: VideoAspectRatio;
  generationId?: string;
  subtitleSettings?: {
    enabled: boolean;
    language: VideoSubtitleLanguage;
    cues: SubtitleCue[];
    style?: SubtitleStyle;
  };
}

export interface VideoResponse {
  success: boolean;
  generationId?: string;
  videoId?: string;
  videoUrl?: string;
  status?: string;
  progress?: number;
  durationSeconds?: number;
  aspectRatio?: VideoAspectRatio;
  error?: string;
}

function normalizeProgress(value: unknown): number {
  const progress = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, progress));
}

/**
 * Recreate short-lived Supabase download URLs from the durable storage path.
 * Stored signed URLs expire; the bucket/path pair does not.
 */
async function resolveStoredVideoUrl(
  metadata: Record<string, unknown>,
  fallbackUrl?: string | null,
): Promise<string | undefined> {
  const bucket =
    typeof metadata.finalStorageBucket === "string"
      ? metadata.finalStorageBucket
      : typeof metadata.storageBucket === "string"
        ? metadata.storageBucket
        : undefined;
  const path =
    typeof metadata.finalStoragePath === "string"
      ? metadata.finalStoragePath
      : typeof metadata.storagePath === "string"
        ? metadata.storagePath
        : undefined;

  if (bucket && path) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, 60 * 60, { download: "final.mp4" });
    if (!error && data?.signedUrl) return data.signedUrl;
  }

  return typeof fallbackUrl === "string" && fallbackUrl.length > 0
    ? fallbackUrl
    : undefined;
}

function validateOptions(options: VideoOptions) {
  const durationSeconds = options.durationSeconds ?? 8;
  const aspectRatio = options.aspectRatio ?? "16:9";

  if (
    !Number.isInteger(durationSeconds) ||
    durationSeconds < 3 ||
    durationSeconds > 900
  ) {
    throw new Error(
      "Video davomiyligi 3 soniyadan 15 daqiqagacha bo‘lishi kerak.",
    );
  }

  if (aspectRatio === "1:1" && durationSeconds <= 15) {
  }

  if (aspectRatio !== "16:9" && aspectRatio !== "9:16" && aspectRatio !== "1:1") {
    throw new Error("Video formati 16:9, 9:16 yoki 1:1 bo‘lishi kerak.");
  }

  if (options.subtitleSettings?.enabled) {
    if (durationSeconds <= 15) {
      throw new Error("Subtitles are currently available for long-form Video Studio renders (over 15 seconds).");
    }
    const { language, cues } = options.subtitleSettings;
    if (!language || !Array.isArray(cues) || cues.length === 0 || cues.length > 10000) {
      throw new Error("Choose a subtitle language and provide 1–10,000 timed SRT cues.");
    }
    let previousEnd = 0;
    for (const cue of cues) {
      if (!Number.isInteger(cue.startMs) || !Number.isInteger(cue.endMs) ||
          cue.startMs < previousEnd || cue.endMs <= cue.startMs ||
          cue.endMs > durationSeconds * 1000 ||
          typeof cue.text !== "string" || !cue.text.trim() || cue.text.length > 5000) {
        throw new Error("Subtitle cues must be valid, chronological, non-overlapping, and within the video duration.");
      }
      previousEnd = cue.endMs;
    }
  }

  return { durationSeconds, aspectRatio };
}

export async function generateVideo(
  prompt: string,
  options: VideoOptions = {},
): Promise<VideoResponse> {
  const cleanPrompt = prompt.trim();

  if (!cleanPrompt) {
    return {
      success: false,
      error: "Video prompt is required.",
    };
  }

  let normalizedOptions: ReturnType<typeof validateOptions>;

  try {
    normalizedOptions = validateOptions(options);
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Video settings are invalid.",
    };
  }

  if (normalizedOptions.durationSeconds === 60 &&
      normalizedOptions.aspectRatio === "9:16" &&
      !options.subtitleSettings?.enabled) {
    const generationId = options.generationId ?? createGenerationId();
    const { data, error } = await invokeEdgeFunction<{
      success: boolean;
      generationId?: string;
      videoId?: string;
      videoUrl?: string;
      status?: string;
      durationSeconds?: number;
      aspectRatio?: VideoAspectRatio;
      error?: string;
      coinsCharged?: boolean;
    }>("video-studio-enqueue", {
      body: {
        generationId,
        prompt: cleanPrompt,
        targetDurationSeconds: 60,
        aspectRatio: "9:16",
        subtitleSettings: { enabled: false, language: "uz", cues: [] },
      },
    });

    if (error) {
      const recovered = await recoverGeneration(generationId);
      if (recovered.success && recovered.data?.status === "completed") {
        return {
          success: true,
          generationId,
          videoId: generationId,
          videoUrl: recovered.data.resultUrl ?? undefined,
          status: "completed",
          progress: 100,
          durationSeconds: 60,
          aspectRatio: "9:16",
        };
      }
      if (recovered.success && recovered.data?.status === "processing") {
        return {
          success: true,
          generationId,
          videoId: generationId,
          status: "processing",
          progress: 0,
          durationSeconds: 60,
          aspectRatio: "9:16",
        };
      }
      return { success: false, generationId, error: recovered.data?.errorMessage ?? error.message };
    }
    if (!data?.success) {
      return { success: false, generationId, error: data?.error ?? "Free FFmpeg video creation failed." };
    }
    return {
      success: true,
      generationId,
      videoId: generationId,
      videoUrl: data.videoUrl,
      status: data.status ?? "completed",
      progress: data.status === "completed" ? 100 : 0,
      durationSeconds: 60,
      aspectRatio: "9:16",
    };
  }

  if (normalizedOptions.durationSeconds > 15) {
    return {
      success: false,
      error: "Bepul Video Studio hozircha faqat 60 soniya, 9:16 formatida ishlaydi. AI-klipli uzun videolar yangi pullik provayder ulanmaguncha o‘chiq. Coin yechilmadi.",
    };
  }


  const generationId = options.generationId ?? createGenerationId();
  const generation = await createGeneration(
    "video",
    undefined,
    cleanPrompt,
    {
      feature: "video",
      durationSeconds: normalizedOptions.durationSeconds,
      aspectRatio: normalizedOptions.aspectRatio,
    },
    generationId,
  );

  if (!generation.success || !generation.generationId) {
    return {
      success: false,
      error:
        generation.error ??
        "Video generation could not be created.",
    };
  }

  const { data, error } = await invokeEdgeFunction<{
    success: boolean;
    generationId?: string;
    videoId?: string;
    videoUrl?: string;
    status?: string;
    progress?: unknown;
    durationSeconds?: number;
    aspectRatio?: VideoAspectRatio;
    error?: string;
  }>("video-generate", {
    body: {
      action: "create",
      generationId: generation.generationId,
      prompt: cleanPrompt,
      durationSeconds: normalizedOptions.durationSeconds,
      aspectRatio: normalizedOptions.aspectRatio,
    },
  });

  if (error) {
    const recovered = await recoverGeneration(generation.generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const meta = recovered.data.metadata ?? {};
      const interactionId = typeof meta.interactionId === "string" ? meta.interactionId : undefined;
      return {
        success: true,
        generationId: generation.generationId,
        videoId: interactionId,
        status: "completed",
        progress: 100,
        videoUrl: recovered.data.resultUrl ?? undefined,
      };
    }
    if (recovered.success && recovered.data?.status === "processing") {
      const meta = recovered.data.metadata ?? {};
      const interactionId = typeof meta.interactionId === "string" ? meta.interactionId : undefined;
      if (interactionId) {
        return {
          success: true,
          generationId: generation.generationId,
          videoId: interactionId,
          status: "processing",
          progress: 0,
        };
      }
    }
    return {
      success: false,
      generationId: generation.generationId,
      error: recovered.data?.status === "failed"
        ? "Video generation failed. Any charged coins have been refunded."
        : error.message,
    };
  }

  if (!data?.success || !data.videoId) {
    return {
      success: false,
      generationId: generation.generationId,
      error: data?.error ?? "Video generation failed.",
    };
  }

  return {
    success: true,
    generationId: generation.generationId,
    videoId: data.videoId,
    videoUrl: data.videoUrl,
    status: data.status ?? "processing",
    progress: normalizeProgress(data.progress),
    durationSeconds: data.durationSeconds ?? normalizedOptions.durationSeconds,
    aspectRatio: data.aspectRatio ?? normalizedOptions.aspectRatio,
  };
}

export async function getVideoStatus(
  generationId: string,
  videoId?: string,
): Promise<VideoResponse> {
  const generation = await getGeneration(generationId);

  if (!generation.success || !generation.data) {
    return {
      success: false,
      generationId,
      error: generation.error ?? "Video generation not found.",
    };
  }

  const metadata = generation.data.metadata ?? {};
  const studioJobId =
    typeof metadata.videoStudioJobId === "string"
      ? metadata.videoStudioJobId
      : undefined;

  if (studioJobId) {
    const { data: job } = await supabase
      .from("video_studio_jobs")
      .select("status,completed_clip_count,planned_clip_count,target_duration_seconds,aspect_ratio")
      .eq("id", studioJobId)
      .eq("user_id", generation.data.userId)
      .maybeSingle();

    const status = job?.status ?? generation.data.status;
    if (status === "failed" || status === "cancelled") {
      await recoverGeneration(generationId);
    }
    const planned = Number(job?.planned_clip_count ?? metadata.plannedClipCount ?? 0);
    const completed = Number(job?.completed_clip_count ?? 0);
    const progress = status === "completed"
      ? 100
      : planned > 0
        ? Math.min(95, Math.round((completed / planned) * 95))
        : 0;

    const videoUrl = status === "completed"
      ? await resolveStoredVideoUrl(metadata, generation.data.resultUrl)
      : undefined;

    return {
      success: true,
      generationId,
      videoId: generationId,
      videoUrl,
      status,
      progress,
      durationSeconds: Number(job?.target_duration_seconds ?? metadata.targetDurationSeconds ?? metadata.durationSeconds ?? 0),
      aspectRatio: (job?.aspect_ratio ?? metadata.aspectRatio) as VideoAspectRatio | undefined,
      error: generation.data.errorMessage ?? undefined,
    };
  }

  const storedInteractionId =
    typeof metadata.interactionId === "string"
      ? metadata.interactionId
      : undefined;
  const interactionId = videoId ?? storedInteractionId;

  if (!interactionId) {
    return {
      success: false,
      generationId,
      error: "Video interaction ID is missing.",
    };
  }

  const { data, error } = await invokeEdgeFunction<{
    success: boolean;
    generationId?: string;
    videoId?: string;
    videoUrl?: string;
    status?: string;
    progress?: unknown;
    error?: string;
  }>("video-generate", {
    body: {
      action: "status",
      generationId,
      videoId: interactionId,
    },
  });

  if (error) {
    return {
      success: false,
      generationId,
      videoId: interactionId,
      error: error.message,
    };
  }

  if (data?.status === "failed") {
    await recoverGeneration(generationId);
  }

  return {
    success: Boolean(data?.success),
    generationId,
    videoId: interactionId,
    videoUrl: data?.videoUrl,
    status: data?.status ?? generation.data.status,
    progress: normalizeProgress(data?.progress),
    error: data?.error,
  };
}
