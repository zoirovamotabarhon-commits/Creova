import { createGeneration, recoverGeneration } from "./generation";
import { invokeEdgeFunction } from "./edgeFunctions";

export interface VoiceOptions {\n  voiceName?: string;\n  voiceGender?: "male" | "female" | "neutral";\n  voiceAge?: number;\n}\n\nexport interface VoiceResponse {
  success: boolean;
  generationId?: string;
  audioUrl?: string;
  error?: string;
}

export async function generateVoice(
  text: string,
): Promise<VoiceResponse> {
  const cleanText = text.trim();

  if (!cleanText) {
    return {
      success: false,
      error: "Voice text is required.",
    };
  }

  const generation =
    await createGeneration(
      "voice",
      undefined,
      cleanText,
      {
        feature: "voice",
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
        "Voice generation could not be created.",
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
      "voice-generate",
      {
        body: {
          generationId:
            generation.generationId,
          text: cleanText,\n          voiceName: options.voiceName ?? "Sulafat",\n          voiceGender: options.voiceGender ?? "neutral",\n          voiceAge: options.voiceAge ?? 35,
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
        ? "Voice generation failed. Any charged coins have been refunded."
        : error.message,
    };
  }

  if (!data?.success) {
    const recovered = await recoverGeneration(generation.generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const recoveredUrl = recovered.data.resultUrl ?? recovered.data.resultText;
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
        "Voice generation failed.",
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
