import { createGeneration, recoverGeneration } from "./generation";
import { invokeEdgeFunction } from "./edgeFunctions";

export interface VoiceOptions {
  voiceName?: string;
  voiceGender?: "male" | "female" | "neutral";
  voiceAge?: number;
}

export interface VoiceResponse {
  success: boolean;
  generationId?: string;
  audioUrl?: string;
  error?: string;
}

const DEFAULT_VOICE = "Sulafat";
const DEFAULT_GENDER: NonNullable<VoiceOptions["voiceGender"]> = "neutral";
const DEFAULT_AGE = 35;

export async function generateVoice(
  text: string,
  options: VoiceOptions = {},
): Promise<VoiceResponse> {
  const cleanText = text.trim();
  const voiceName = options.voiceName?.trim() || DEFAULT_VOICE;
  const voiceGender = options.voiceGender ?? DEFAULT_GENDER;
  const voiceAge = options.voiceAge ?? DEFAULT_AGE;

  if (!cleanText) {
    return { success: false, error: "Voice text is required." };
  }

  if (!Number.isInteger(voiceAge) || voiceAge < 5 || voiceAge > 90 || voiceAge % 5 !== 0) {
    return { success: false, error: "Voice age must be between 5 and 90 in 5-year steps." };
  }

  if (!["male", "female", "neutral"].includes(voiceGender)) {
    return { success: false, error: "Invalid voice style." };
  }

  const generation = await createGeneration(
    "voice",
    undefined,
    cleanText,
    {
      feature: "voice",
      voiceName,
      voiceGender,
      voiceAge,
    },
  );

  if (!generation.success || !generation.generationId) {
    return {
      success: false,
      error: generation.error ?? "Voice generation could not be created.",
    };
  }

  const generationId = generation.generationId;
  const { data, error } = await invokeEdgeFunction<{
    success: boolean;
    audioUrl?: string;
    audio_url?: string;
    error?: string;
  }>("voice-generate", {
    body: {
      generationId,
      text: cleanText,
      voiceName,
      voiceGender,
      voiceAge,
    },
  });

  if (error || !data?.success) {
    const recovered = await recoverGeneration(generationId);
    if (recovered.success && recovered.data?.status === "completed") {
      const recoveredUrl = recovered.data.resultUrl ?? recovered.data.resultText;
      if (typeof recoveredUrl === "string" && recoveredUrl.trim()) {
        return { success: true, generationId, audioUrl: recoveredUrl };
      }
    }

    return {
      success: false,
      generationId,
      error:
        recovered.data?.status === "failed"
          ? "Voice generation failed. Any charged coins have been refunded."
          : data?.error ?? error?.message ?? recovered.error ?? "Voice generation failed.",
    };
  }

  const audioUrl = data.audioUrl ?? data.audio_url;
  if (typeof audioUrl !== "string" || !audioUrl.trim()) {
    return {
      success: false,
      generationId,
      error: "Audio generation completed without returning an audio URL.",
    };
  }

  return { success: true, generationId, audioUrl };
}
