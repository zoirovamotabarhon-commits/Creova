import { spawn } from "node:child_process";
import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_VIDEO_DURATION_SECONDS = 15 * 60;

export const SUPPORTED_SUBTITLE_LANGUAGES = Object.freeze([
  "ar", "az", "bg", "bn", "cs", "da", "de", "el", "en", "es",
  "et", "fa", "fi", "fr", "he", "hi", "hr", "hu", "hy", "id",
  "it", "ja", "ka", "kk", "ko", "ky", "lt", "lv", "ms", "nl",
  "no", "pl", "pt", "ro", "ru", "sk", "sl", "sr", "sv", "sw",
  "tg", "th", "tr", "uk", "ur", "uz", "vi", "zh",
]);
const LANGUAGES = new Set(SUPPORTED_SUBTITLE_LANGUAGES);
export const WATERMARK_TEXT = "CREOVA";

// The watermark is burned into the final, concatenated timeline from t=0
// through the requested final frame (not appended as an end card).
export function buildWatermarkFilter(durationSeconds) {
  if (!Number.isInteger(durationSeconds) || durationSeconds < 1 ||
      durationSeconds > MAX_VIDEO_DURATION_SECONDS) {
    throw new Error("Watermark duration must be between 1 and 900 seconds.");
  }
  return "drawtext=fontfile='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'" +
    ":text='" + WATERMARK_TEXT + "':fontcolor=white@0.92:fontsize=28" +
    ":box=1:boxcolor=black@0.38:boxborderw=8" +
    ":x=w-tw-28:y=h-th-28:enable='between(t,0," + durationSeconds + ")'";
}

const DEFAULT_STYLE = {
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

function assertColor(value, field) {
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(field + " must be a six-digit hex color.");
  }
  return value.slice(1).toUpperCase();
}

function assColor(hex, alpha = 0) {
  const rgb = assertColor(hex, "Color");
  return "&H" + alpha.toString(16).padStart(2, "0").toUpperCase() +
    rgb.slice(4, 6) + rgb.slice(2, 4) + rgb.slice(0, 2);
}

export function validateRenderManifest(manifest) {
  if (!manifest || typeof manifest !== "object") {
    throw new Error("Render manifest is required.");
  }

  const duration = Number(manifest.targetDurationSeconds);
  if (!Number.isInteger(duration) || duration < 1 ||
      duration > MAX_VIDEO_DURATION_SECONDS) {
    throw new Error("Target duration must be between 1 and 900 seconds.");
  }

  if (!Array.isArray(manifest.clips) || manifest.clips.length === 0 ||
      manifest.clips.length > 120) {
    throw new Error("Provide between 1 and 120 video clips.");
  }

  const clipDuration = manifest.clips.reduce((total, clip) => {
    if (!clip || typeof clip.path !== "string" || !clip.path.trim()) {
      throw new Error("Every clip must have a local file path.");
    }
    const seconds = Number(clip.durationSeconds);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 15) {
      throw new Error("Each source clip must be between 0 and 15 seconds.");
    }
    return total + seconds;
  }, 0);

  if (clipDuration + 0.25 < duration) {
    throw new Error(
      "Source clips total " + clipDuration.toFixed(2) +
      " seconds, less than the requested " + duration + " seconds.",
    );
  }

  const aspectRatio = manifest.aspectRatio ?? "16:9";
  if (!["16:9", "9:16", "1:1"].includes(aspectRatio)) {
    throw new Error("Aspect ratio must be 16:9, 9:16 or 1:1.");
  }

  const subtitles = manifest.subtitles ?? {};
  if (subtitles.enabled) {
    if (!LANGUAGES.has(subtitles.language)) {
      throw new Error("Subtitle language is not in the supported 48-language list.");
    }
    if (!Array.isArray(subtitles.cues) || subtitles.cues.length > 10000) {
      throw new Error("Subtitle cues must be an array of at most 10000 items.");
    }
    let previousCueEndMs = 0;
    for (const cue of subtitles.cues) {
      if (!Number.isInteger(cue.startMs) || !Number.isInteger(cue.endMs) ||
          cue.startMs < previousCueEndMs || cue.endMs <= cue.startMs ||
          cue.endMs > duration * 1000 ||
          typeof cue.text !== "string" || !cue.text.trim() || cue.text.length > 5000) {
        throw new Error("A subtitle cue has invalid timing, overlapping cues, or out-of-range timing or text.");
      }
      previousCueEndMs = cue.endMs;
    }
  }

  return {
    ...manifest,
    targetDurationSeconds: duration,
    aspectRatio,
    subtitles: {
      enabled: Boolean(subtitles.enabled),
      language: subtitles.language ?? "en",
      cues: subtitles.cues ?? [],
      style: normalizeSubtitleStyle(subtitles.style ?? {}),
    },
  };
}

export function normalizeSubtitleStyle(input = {}) {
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
  if (!Number.isFinite(style.outline) || style.outline < 0 || style.outline > 8 ||
      !Number.isFinite(style.shadow) || style.shadow < 0 || style.shadow > 8) {
    throw new Error("Subtitle outline and shadow must be between 0 and 8.");
  }
  assertColor(style.textColor, "Text color");
  assertColor(style.backgroundColor, "Background color");

  if (style.position === "custom" &&
      (!Number.isFinite(style.customX) || !Number.isFinite(style.customY) ||
       style.customX < 0 || style.customX > 1 ||
       style.customY < 0 || style.customY > 1)) {
    throw new Error("Custom subtitle coordinates must be between 0 and 1.");
  }

  return style;
}

export function formatAssTimestamp(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new Error("Subtitle timestamps must be non-negative.");
  }
  const cs = Math.floor(milliseconds / 10);
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const f = cs % 100;
  return h + ":" + String(m).padStart(2, "0") + ":" +
    String(s).padStart(2, "0") + "." + String(f).padStart(2, "0");
}

function escapeAss(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\r\n|\r|\n/g, "\\N");
}

export function buildAssDocument(cues, inputStyle = {}, resolution = { width: 1920, height: 1080 }) {
  const style = normalizeSubtitleStyle(inputStyle);
  const alignment = style.position === "top" ? 8 :
    style.position === "center" ? 5 : 2;
  const alpha = Math.round((1 - style.backgroundOpacity) * 255);
  const rows = [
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
      assColor(style.backgroundColor, alpha),
      0, 0, 0, 0, 100, 100, 0, 0, 3,
      style.outline, style.shadow, alignment,
      style.marginLeft, style.marginRight, style.marginVertical, 1,
    ].join(","),
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  for (const cue of cues) {
    let text = escapeAss(cue.text.trim());
    if (style.position === "custom") {
      text = "{\\pos(" + Math.round(style.customX * resolution.width) +
        "," + Math.round(style.customY * resolution.height) + ")}" + text;
    }
    rows.push([
      "Dialogue: 0",
      formatAssTimestamp(cue.startMs),
      formatAssTimestamp(cue.endMs),
      "Default", "", 0, 0, 0, "", text,
    ].join(","));
  }

  return rows.join("\n") + "\n";
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(command + " exited with code " + code + ": " + stderr.slice(-4000)));
    });
  });
}

async function hasAudio(filePath) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffprobe", [
      "-v", "error", "-select_streams", "a:0",
      "-show_entries", "stream=index", "-of", "csv=p=0", filePath,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let error = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { error += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) reject(new Error("ffprobe failed: " + error));
      else resolve(Boolean(output.trim()));
    });
  });
}

function concatQuote(filePath) {
  return "'" + filePath.replace(/'/g, "'\\''") + "'";
}

function filterQuote(filePath) {
  return filePath.replace(/\\/g, "\\\\").replace(/:/g, "\\:")
    .replace(/'/g, "\\'").replace(/,/g, "\\,")
    .replace(/\[/g, "\\[").replace(/\]/g, "\\]");
}


/**
 * Free fallback: create four simple animated-text scenes locally with FFmpeg.
 * This deliberately does not call an external AI/video provider or charge coins.
 */
export async function createFreeTestVideo(prompt, workDir, outputPath, aspectRatio = "9:16") {
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 9000) {
    throw new Error("A prompt of 1–9000 characters is required.");
  }
  if (!["9:16", "16:9", "1:1"].includes(aspectRatio)) {
    throw new Error("Aspect ratio must be 16:9, 9:16 or 1:1.");
  }
  await mkdir(workDir, { recursive: true });
  const words = prompt.trim().replace(/\s+/g, " ").split(" ");
  const chunks = Array.from({ length: 4 }, (_, index) => {
    const start = Math.floor(index * words.length / 4);
    const end = Math.floor((index + 1) * words.length / 4);
    const part = words.slice(start, end).join(" ").trim();
    return part || prompt.trim();
  });
  const portrait = aspectRatio === "9:16";
  const square = aspectRatio === "1:1";
  const width = portrait || square ? 720 : 1280;
  const height = portrait ? 1280 : 720;
  const palettes = ["0B1F33", "183A37", "35204A", "432818"];
  const clips = [];
  for (let index = 0; index < 4; index += 1) {
    const clipPath = path.join(workDir, "free-scene-" + index + ".mp4");
    const textPath = path.join(workDir, "free-scene-" + index + ".txt");
    const lines = [];
    let line = "";
    for (const word of chunks[index].split(/\s+/)) {
      if ((line + " " + word).trim().length > (portrait ? 26 : 42)) {
        if (line) lines.push(line);
        line = word;
      } else line = (line + " " + word).trim();
    }
    if (line) lines.push(line);
    await writeFile(textPath, "CREOVA  •  " + String(index + 1).padStart(2, "0") + "/04\n\n" + lines.join("\n"), "utf8");
    const textFilter = "drawtext=fontfile='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'" +
      ":textfile='" + filterQuote(textPath) + "'" +
      ":fontcolor=white:fontsize=" + (portrait ? 58 : 64) +
      ":line_spacing=22:x=(w-text_w)/2:y=(h-text_h)/2" +
      ":box=1:boxcolor=black@0.34:boxborderw=42";
    await run("ffmpeg", [
      "-y", "-f", "lavfi", "-i",
      "color=c=0x" + palettes[index] + ":s=" + width + "x" + height + ":r=24:d=15",
      "-vf", textFilter, "-t", "15", "-an",
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "27",
      "-pix_fmt", "yuv420p", clipPath,
    ]);
    clips.push({ path: clipPath, durationSeconds: 15 });
  }
  return renderVideo({
    targetDurationSeconds: 60,
    aspectRatio,
    clips,
    subtitles: { enabled: false, language: "uz", cues: [] },
  }, path.join(workDir, "final-work"), outputPath, { width, height, preset: "ultrafast" });
}

export async function renderVideo(manifestInput, workDir, outputPath, options = {}) {
  const manifest = validateRenderManifest(manifestInput);
  await mkdir(workDir, { recursive: true });
  await mkdir(path.dirname(outputPath), { recursive: true });

  const portrait = manifest.aspectRatio === "9:16";
  const square = manifest.aspectRatio === "1:1";
  const width = options.width ?? (portrait || square ? 1080 : 1920);
  const height = options.height ?? (portrait ? 1920 : 1080);
  const normalizedPaths = [];

  for (let index = 0; index < manifest.clips.length; index += 1) {
    const clip = manifest.clips[index];
    const source = path.resolve(clip.path);
    await access(source);
    const normalized = path.join(workDir, "clip-" + String(index).padStart(4, "0") + ".mp4");
    const audio = await hasAudio(source);
    const args = ["-y", "-i", source];

    if (!audio) {
      args.push(
        "-f", "lavfi", "-i",
        "anullsrc=channel_layout=stereo:sample_rate=48000",
      );
    }

    args.push(
      "-map", "0:v:0",
      "-map", audio ? "0:a:0?" : "1:a:0",
      "-vf",
      "scale=" + width + ":" + height +
        ":force_original_aspect_ratio=decrease," +
        "pad=" + width + ":" + height + ":(ow-iw)/2:(oh-ih)/2," +
        "fps=30,setsar=1",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
      "-shortest", normalized,
    );

    await run("ffmpeg", args);
    normalizedPaths.push(normalized);
  }

  const concatFile = path.join(workDir, "concat.txt");
  await writeFile(
    concatFile,
    normalizedPaths.map((file) => "file " + concatQuote(file)).join("\n") + "\n",
    "utf8",
  );

  const filters = [];
  if (manifest.subtitles.enabled && manifest.subtitles.cues.length) {
    const assPath = path.join(workDir, "subtitles.ass");
    await writeFile(
      assPath,
      buildAssDocument(manifest.subtitles.cues, manifest.subtitles.style, { width, height }),
      "utf8",
    );
    filters.push("subtitles='" + filterQuote(assPath) + "'");
  }

  // Apply after concatenation so the same continuous watermark spans every
  // source clip and the complete exported MP4 timeline.
  filters.push(buildWatermarkFilter(manifest.targetDurationSeconds));

  await run("ffmpeg", [
    "-y", "-f", "concat", "-safe", "0", "-i", concatFile,
    "-t", String(manifest.targetDurationSeconds),
    "-vf", filters.join(","),
    "-c:v", "libx264", "-preset", options.preset ?? "medium", "-crf", "23",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k",
    "-movflags", "+faststart",
    outputPath,
  ]);

  await access(outputPath);
  return {
    outputPath,
    durationSeconds: manifest.targetDurationSeconds,
    clipCount: manifest.clips.length,
    subtitlesBurnedIn: manifest.subtitles.enabled,
    watermarkBurnedIn: true,
    mimeType: "video/mp4",
  };
}
