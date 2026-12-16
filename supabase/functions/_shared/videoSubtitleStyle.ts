export type VideoSubtitlePosition = "bottom" | "top" | "center" | "custom";

export interface NormalizedVideoSubtitleStyle {
  position: VideoSubtitlePosition;
  fontName: string;
  fontSize: number;
  textColor: string;
  backgroundColor: string;
  backgroundOpacity: number;
  outline: number;
  shadow: number;
  marginLeft: number;
  marginRight: number;
  marginVertical: number;
  customX?: number;
  customY?: number;
}

const DEFAULT_STYLE: NormalizedVideoSubtitleStyle = {
  position: "bottom",
  fontName: "Arial",
  fontSize: 42,
  textColor: "#FFFFFF",
  backgroundColor: "#000000",
  backgroundOpacity: 0.55,
  outline: 1,
  shadow: 0,
  marginLeft: 48,
  marginRight: 48,
  marginVertical: 48,
};

function boundedNumber(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number,
  integer = false,
  field = "Value",
): number {
  const candidate = value === undefined ? fallback : value;
  if (typeof candidate !== "number" || !Number.isFinite(candidate) ||
      candidate < minimum || candidate > maximum ||
      (integer && !Number.isInteger(candidate))) {
    throw new Error(field + " is outside its allowed range.");
  }
  return candidate;
}

function color(value: unknown, fallback: string, field: string): string {
  const candidate = value === undefined ? fallback : value;
  if (typeof candidate !== "string" || !/^#[0-9a-fA-F]{6}$/.test(candidate)) {
    throw new Error(field + " must be a six-digit hex color.");
  }
  return candidate.toUpperCase();
}

export function normalizeVideoSubtitleStyle(input: unknown): NormalizedVideoSubtitleStyle {
  if (input !== undefined && input !== null &&
      (typeof input !== "object" || Array.isArray(input))) {
    throw new Error("Subtitle style must be an object.");
  }
  const value = (input ?? {}) as Record<string, unknown>;
  const position = value.position === undefined ? DEFAULT_STYLE.position : value.position;
  if (position !== "bottom" && position !== "top" &&
      position !== "center" && position !== "custom") {
    throw new Error("Unsupported subtitle position.");
  }

  const fontNameValue = value.fontName === undefined ? DEFAULT_STYLE.fontName : value.fontName;
  if (typeof fontNameValue !== "string" || !fontNameValue.trim() ||
      fontNameValue.length > 64 || /[,\\r\\n]/.test(fontNameValue)) {
    throw new Error("Subtitle font name is invalid.");
  }

  const result: NormalizedVideoSubtitleStyle = {
    position,
    fontName: fontNameValue.trim(),
    fontSize: boundedNumber(value.fontSize, DEFAULT_STYLE.fontSize, 12, 96, true, "Font size"),
    textColor: color(value.textColor, DEFAULT_STYLE.textColor, "Text color"),
    backgroundColor: color(value.backgroundColor, DEFAULT_STYLE.backgroundColor, "Background color"),
    backgroundOpacity: boundedNumber(value.backgroundOpacity, DEFAULT_STYLE.backgroundOpacity, 0, 1, false, "Background opacity"),
    outline: boundedNumber(value.outline, DEFAULT_STYLE.outline, 0, 8, false, "Outline"),
    shadow: boundedNumber(value.shadow, DEFAULT_STYLE.shadow, 0, 8, false, "Shadow"),
    marginLeft: boundedNumber(value.marginLeft, DEFAULT_STYLE.marginLeft, 0, 500, true, "Left margin"),
    marginRight: boundedNumber(value.marginRight, DEFAULT_STYLE.marginRight, 0, 500, true, "Right margin"),
    marginVertical: boundedNumber(value.marginVertical, DEFAULT_STYLE.marginVertical, 0, 500, true, "Vertical margin"),
  };

  if (position === "custom") {
    result.customX = boundedNumber(value.customX, 0.5, 0, 1, false, "Custom X");
    result.customY = boundedNumber(value.customY, 0.9, 0, 1, false, "Custom Y");
  }
  return result;
}
