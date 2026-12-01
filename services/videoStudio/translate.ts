import { invokeEdgeFunction } from "../edgeFunctions";
import type {
  SubtitleCue,
  VideoSubtitleLanguage,
} from "./subtitles";

export interface TranslateSubtitleOptions {
  generationId: string;
  sourceLanguage?: VideoSubtitleLanguage | "auto";
  targetLanguage: VideoSubtitleLanguage;
  cues: SubtitleCue[];
}

export interface TranslateSubtitleResult {
  success: boolean;
  generationId?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  translatedCues?: SubtitleCue[];
  error?: string;
}

export async function translateSubtitleCues(
  options: TranslateSubtitleOptions,
): Promise<TranslateSubtitleResult> {
  if (!options.generationId.trim()) {
    return { success: false, error: "Generation ID is required." };
  }
  if (!options.cues.length || options.cues.length > 1000) {
    return {
      success: false,
      error: "Subtitle translation supports between 1 and 1000 cues per request.",
    };
  }

  const { data, error } = await invokeEdgeFunction<{
    success: boolean;
    generationId?: string;
    sourceLanguage?: string;
    targetLanguage?: string;
    translatedCues?: SubtitleCue[];
    error?: string;
  }>("video-studio-translate", {
    body: {
      generationId: options.generationId,
      sourceLanguage: options.sourceLanguage ?? "auto",
      targetLanguage: options.targetLanguage,
      cues: options.cues,
    },
  });

  if (error) {
    return { success: false, error: error.message };
  }
  if (!data?.success || !Array.isArray(data.translatedCues)) {
    return {
      success: false,
      error: data?.error ?? "Subtitle translation failed.",
    };
  }

  return {
    success: true,
    generationId: data.generationId,
    sourceLanguage: data.sourceLanguage,
    targetLanguage: data.targetLanguage,
    translatedCues: data.translatedCues,
  };
}
