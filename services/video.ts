import { invokeEdgeFunction } from "./edgeFunctions";
import {
  createGeneration,
  getGeneration,
  recoverGeneration,
} from "./generation";

export type VideoAspectRatio = "16:9" | "9:16";

export interface VideoOptions {
  durationSeconds?: number;
  aspectRatio?: VideoAspectRatio;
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

function validateOptions(options: VideoOptions) {
  const durationSeconds = options.durationSeconds ?? 8;
  const aspectRatio = options.aspectRatio ?? "16:9";

  if (
    !Number.isInteger(durationSeconds) ||
    durationSeconds < 3 ||
    durationSeconds > 15
  ) {
    throw new Error(
      "Hozirgi video modeli bitta klipni 3–15 soniya oralig‘ida yaratadi.",
    );
  }

  if (aspectRatio !== "16:9" && aspectRatio !== "9:16") {
    throw new Error("Qisqa video formati 16:9 yoki 9:16 bo‘lishi kerak.");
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

  const generation = await createGeneration(
    "video",
    undefined,
    cleanPrompt,
    {
      feature: "video",
      durationSeconds: normalizedOptions.durationSeconds,
      aspectRatio: normalizedOptions.aspectRatio,
    },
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
