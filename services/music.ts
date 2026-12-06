import { createGeneration, recoverGeneration } from "./generation";
import { invokeEdgeFunction } from "./edgeFunctions";

export interface MusicGenerationResult {
  success: boolean;
  generationId?: string;
  audioUrl?: string;
  error?: string;
}

export type MusicResponse =
  MusicGenerationResult;

export async function generateMusic(
  prompt: string,
): Promise<MusicGenerationResult> {
  const cleanPrompt = prompt.trim();

  if (!cleanPrompt) {
    return {
      success: false,
      error: "Music prompt is required.",
    };
  }

  const generation =
    await createGeneration(
      "music",
      undefined,
      cleanPrompt,
      {
        feature: "music",
      },
    );

  if (
    !generation.success ||
    !generation.generationId
  ) {
    return {
      success: false,
      error:
        generation.error ??
        "Music generation could not be created.",
    };
  }

  const {
    data,
    error,
  } =
    await invokeEdgeFunction<{
      success: boolean;
      audioUrl?: string;
      audio_url?: string;
      error?: string;
    }>(
      "music-generate",
      {
        body: {
          generationId:
            generation.generationId,
          prompt: cleanPrompt,
        },
      },
    );

  if (error) {
    const recovered = await recoverGeneration(generation.generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const recoveredUrl = recovered.data.resultUrl ?? recovered.data.resultText;
      if (typeof recoveredUrl === "string" && recoveredUrl.trim()) {
        return { success: true, generationId: generation.generationId, audioUrl: recoveredUrl };
      }
    }
    return {
      success: false,
      generationId: generation.generationId,
      error: recovered.data?.status === "failed"
        ? "Music generation failed. Any charged coins have been refunded."
        : error.message,
    };
  }

  if (!data?.success) {
    const recovered = await recoverGeneration(generation.generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const recoveredUrl = recovered.data.resultUrl ?? recovered.data.resultUrl ?? recovered.data.resultText;
      if (typeof recoveredUrl === "string" && recoveredUrl.trim()) {
        return { success: true, generationId: generation.generationId, audioUrl: recoveredUrl };
      }
    }
    return {
      success: false,
      generationId:
        generation.generationId,
      error:
        data?.error ??
        "Music generation failed.",
    };
  }

  const returnedUrl = data.audioUrl ?? data.audio_url;

  if (typeof returnedUrl !== "string" || !returnedUrl.trim()) {
    return {
      success: false,
      generationId: generation.generationId,
      error: "Audio generation completed without returning an audio URL.",
    };
  }

  return {
    success: true,
    generationId: generation.generationId,
    audioUrl: returnedUrl,
  };
}
