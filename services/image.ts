import { createGeneration, recoverGeneration } from "./generation";
import { invokeEdgeFunction } from "./edgeFunctions";

export interface ImageGenerationResult {
  success: boolean;
  generationId?: string;
  imageUrl?: string;
  error?: string;
}

export type ImageResponse =
  ImageGenerationResult;

export async function generateImage(
  prompt: string,
): Promise<ImageGenerationResult> {
  const cleanPrompt = prompt.trim();

  if (!cleanPrompt) {
    return {
      success: false,
      error: "Image prompt is required.",
    };
  }

  const generation =
    await createGeneration(
      "image",
      undefined,
      cleanPrompt,
      {
        feature: "image",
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
        "Image generation could not be created.",
    };
  }

  const {
    data,
    error,
  } =
    await invokeEdgeFunction<{
      success: boolean;
      imageUrl?: string;
      image_url?: string;
      error?: string;
    }>(
      "image-generate",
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
      const recoveredUrl = recovered.data.resultText ?? recovered.data.resultUrl;
      if (typeof recoveredUrl === "string" && recoveredUrl.trim()) {
        return { success: true, generationId: generation.generationId, imageUrl: recoveredUrl };
      }
    }
    return {
      success: false,
      generationId: generation.generationId,
      error: recovered.data?.status === "failed"
        ? "Image generation failed. Any charged coins have been refunded."
        : error.message,
    };
  }

  if (!data?.success) {
    const recovered = await recoverGeneration(generation.generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const recoveredUrl = recovered.data.resultText ?? recovered.data.resultUrl ?? recovered.data.resultText;
      if (typeof recoveredUrl === "string" && recoveredUrl.trim()) {
        return { success: true, generationId: generation.generationId, imageUrl: recoveredUrl };
      }
    }
    return {
      success: false,
      generationId:
        generation.generationId,
      error:
        data?.error ??
        "Image generation failed.",
    };
  }

  const returnedUrl = data.imageUrl ?? data.image_url;

  if (typeof returnedUrl !== "string" || !returnedUrl.trim()) {
    return {
      success: false,
      generationId: generation.generationId,
      error: "Image generation completed without returning a image URL.",
    };
  }

  return {
    success: true,
    generationId: generation.generationId,
    imageUrl: returnedUrl,
  };
    }
