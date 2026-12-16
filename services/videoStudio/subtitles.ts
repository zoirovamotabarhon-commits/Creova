export const VIDEO_SUBTITLE_LANGUAGES = [
  { code: "ar", name: "العربية" },
  { code: "az", name: "Azərbaycanca" },
  { code: "bg", name: "Български" },
  { code: "bn", name: "বাংলা" },
  { code: "cs", name: "Čeština" },
  { code: "da", name: "Dansk" },
  { code: "de", name: "Deutsch" },
  { code: "el", name: "Ελληνικά" },
  { code: "en", name: "English" },
  { code: "es", name: "Español" },
  { code: "et", name: "Eesti" },
  { code: "fa", name: "فارسی" },
  { code: "fi", name: "Suomi" },
  { code: "fr", name: "Français" },
  { code: "he", name: "עברית" },
  { code: "hi", name: "हिन्दी" },
  { code: "hr", name: "Hrvatski" },
  { code: "hu", name: "Magyar" },
  { code: "hy", name: "Հայերեն" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "it", name: "Italiano" },
  { code: "ja", name: "日本語" },
  { code: "ka", name: "ქართული" },
  { code: "kk", name: "Қазақша" },
  { code: "ko", name: "한국어" },
  { code: "ky", name: "Кыргызча" },
  { code: "lt", name: "Lietuvių" },
  { code: "lv", name: "Latviešu" },
  { code: "ms", name: "Bahasa Melayu" },
  { code: "nl", name: "Nederlands" },
  { code: "no", name: "Norsk" },
  { code: "pl", name: "Polski" },
  { code: "pt", name: "Português" },
  { code: "ro", name: "Română" },
  { code: "ru", name: "Русский" },
  { code: "sk", name: "Slovenčina" },
  { code: "sl", name: "Slovenščina" },
  { code: "sr", name: "Српски" },
  { code: "sv", name: "Svenska" },
  { code: "sw", name: "Kiswahili" },
  { code: "tg", name: "Тоҷикӣ" },
  { code: "th", name: "ไทย" },
  { code: "tr", name: "Türkçe" },
  { code: "uk", name: "Українська" },
  { code: "ur", name: "اردو" },
  { code: "uz", name: "O‘zbekcha" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "zh", name: "中文" },
] as const;

export type VideoSubtitleLanguage =
  (typeof VIDEO_SUBTITLE_LANGUAGES)[number]["code"];

export type SubtitlePosition = "bottom" | "top" | "center" | "custom";

export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleStyle {
  position?: SubtitlePosition;
  fontName?: string;
  fontSize?: number;
  textColor?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  outline?: number;
  shadow?: number;
  marginLeft?: number;
  marginRight?: number;
  marginVertical?: number;
  customX?: number;
  customY?: number;
}

const DEFAULT_STYLE: Required<
  Omit<SubtitleStyle, "customX" | "customY">
> = {
  position: "bottom",
  fontName: "Arial",
  fontSize: 36,
  textColor: "#FFFFFF",
  backgroundColor: "#000000",
  backgroundOpacity: 0.55,
  outline: 1,
  shadow: 0,
  marginLeft: 48,
  marginRight: 48,
  marginVertical: 48,
};

function assertColor(value: string, field: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(field + " must be a six-digit hex color.");
  }
  return value.slice(1).toUpperCase();
}

function assColor(hex: string, alpha = 0): string {
  const rgb = assertColor(hex, "Color");
  const red = rgb.slice(0, 2);
  const green = rgb.slice(2, 4);
  const blue = rgb.slice(4, 6);
  return "&H" + alpha.toString(16).padStart(2, "0").toUpperCase() +
    blue + green + red;
}

export function formatAssTimestamp(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new Error("Subtitle timestamps must be non-negative numbers.");
  }

  const centiseconds = Math.floor(milliseconds / 10);
  const hours = Math.floor(centiseconds / 360000);
  const minutes = Math.floor((centiseconds % 360000) / 6000);
  const seconds = Math.floor((centiseconds % 6000) / 100);
  const fraction = centiseconds % 100;

  return [
    String(hours),
    String(minutes).padStart(2, "0"),
    String(seconds).padStart(2, "0") + "." +
      String(fraction).padStart(2, "0"),
  ].join(":");
}

export function escapeAssText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\r\n|\r|\n/g, "\\N");
}

export function normalizeSubtitleStyle(
  input: SubtitleStyle = {},
): Required<Omit<SubtitleStyle, "customX" | "customY">> &
  Pick<SubtitleStyle, "customX" | "customY"> {
  const style = { ...DEFAULT_STYLE, ...input };

  if (!["bottom", "top", "center", "custom"].includes(style.position)) {
    throw new Error("Unsupported subtitle position.");
  }
  if (!Number.isInteger(style.fontSize) || style.fontSize < 12 || style.fontSize > 96) {
    throw new Error("Subtitle font size must be between 12 and 96.");
  }
  if (!Number.isFinite(style.backgroundOpacity) ||
      style.backgroundOpacity < 0 || style.backgroundOpacity > 1) {
    throw new Error("Subtitle background opacity must be between 0 and 1.");
  }
  if (!Number.isFinite(style.outline) || style.outline < 0 || style.outline > 8) {
    throw new Error("Subtitle outline must be between 0 and 8.");
  }
  if (!Number.isFinite(style.shadow) || style.shadow < 0 || style.shadow > 8) {
    throw new Error("Subtitle shadow must be between 0 and 8.");
  }
  assertColor(style.textColor, "Text color");
  assertColor(style.backgroundColor, "Background color");

  if (style.position === "custom") {
    if (!Number.isFinite(style.customX) || !Number.isFinite(style.customY) ||
        style.customX! < 0 || style.customX! > 1 ||
        style.customY! < 0 || style.customY! > 1) {
      throw new Error("Custom subtitle coordinates must be between 0 and 1.");
    }
  }

  return style;
}

export function buildAssSubtitles(
  cues: SubtitleCue[],
  inputStyle: SubtitleStyle = {},
  resolution = { width: 1920, height: 1080 },
): string {
  if (!Array.isArray(cues)) {
    throw new Error("Subtitle cues must be an array.");
  }
  if (!Number.isInteger(resolution.width) || !Number.isInteger(resolution.height) ||
      resolution.width < 1 || resolution.height < 1) {
    throw new Error("Subtitle render resolution is invalid.");
  }

  const style = normalizeSubtitleStyle(inputStyle);
  const alignment = style.position === "top"
    ? 8
    : style.position === "center"
    ? 5
    : 2;
  const backgroundAlpha = Math.round((1 - style.backgroundOpacity) * 255);
  const lines = [
    "[Script Info]",
    "ScriptType: v4.00+",
    "PlayResX: " + resolution.width,
    "PlayResY: " + resolution.height,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    [
      "Style: Default",
      style.fontName.replace(/[,\r\n]/g, ""),
      style.fontSize,
      assColor(style.textColor),
      assColor(style.textColor),
      assColor(style.backgroundColor),
      assColor(style.backgroundColor, backgroundAlpha),
      0, 0, 0, 0, 100, 100, 0, 0, 3,
      style.outline, style.shadow, alignment,
      style.marginLeft, style.marginRight, style.marginVertical, 1,
    ].join(","),
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  for (const cue of cues) {
    if (!Number.isFinite(cue.startMs) || !Number.isFinite(cue.endMs) ||
        cue.startMs < 0 || cue.endMs <= cue.startMs ||
        typeof cue.text !== "string" || !cue.text.trim()) {
      throw new Error("Each subtitle cue needs valid times and non-empty text.");
    }

    let text = escapeAssText(cue.text.trim());
    if (style.position === "custom") {
      const x = Math.round(style.customX! * resolution.width);
      const y = Math.round(style.customY! * resolution.height);
      text = "{\\pos(" + x + "," + y + ")}" + text;
    }

    lines.push([
      "Dialogue: 0",
      formatAssTimestamp(cue.startMs),
      formatAssTimestamp(cue.endMs),
      "Default",
      "",
      0, 0, 0, "",
      text,
    ].join(","));
  }

  return lines.join("\n") + "\n";
}

/**
 * Parse standard SubRip (.srt) text into timestamped cues.
 * Reject malformed, overlapping, empty, or out-of-range subtitle blocks.
 */
export function parseSrtSubtitles(
  input: string,
  maxDurationMs = 15 * 60 * 1000,
): SubtitleCue[] {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("SRT subtitle text is required.");
  }
  if (!Number.isFinite(maxDurationMs) || maxDurationMs <= 0) {
    throw new Error("Subtitle duration limit is invalid.");
  }

  const blocks = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length > 10000) {
    throw new Error("A maximum of 10,000 subtitle cues is supported.");
  }

  const toMilliseconds = (value: string): number => {
    const match = /^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
    if (!match) throw new Error("Invalid SRT timestamp: " + value);
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const milliseconds = Number(match[4]);
    return (((hours * 60 + minutes) * 60) + seconds) * 1000 + milliseconds;
  };

  const cues: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0) throw new Error("An SRT block is missing its timing line.");
    const timing = /^\s*(\d{2,}:[0-5]\d:[0-5]\d[,.]\d{3})\s+-->\s+(\d{2,}:[0-5]\d:[0-5]\d[,.]\d{3})(?:\s+.*)?$/.exec(lines[timingIndex]);
    if (!timing) throw new Error("Invalid SRT timing line.");
    const startMs = toMilliseconds(timing[1]);
    const endMs = toMilliseconds(timing[2]);
    const text = lines.slice(timingIndex + 1).join("\n").trim();
    if (!text || endMs <= startMs) {
      throw new Error("Each SRT cue needs non-empty text and a positive duration.");
    }
    if (endMs > maxDurationMs) {
      throw new Error("An SRT cue extends beyond the selected video duration.");
    }
    cues.push({ startMs, endMs, text });
  }

  cues.sort((a, b) => a.startMs - b.startMs);
  for (let index = 1; index < cues.length; index += 1) {
    if (cues[index].startMs < cues[index - 1].endMs) {
      throw new Error("SRT subtitle cues must not overlap.");
    }
  }
  return cues;
}
