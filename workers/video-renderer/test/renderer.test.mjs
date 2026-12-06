import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VIDEO_DURATION_SECONDS,
  SUPPORTED_SUBTITLE_LANGUAGES,
  WATERMARK_TEXT,
  buildAssDocument,
  formatAssTimestamp,
  validateRenderManifest,
} from "../src/renderer.mjs";

const base = {
  targetDurationSeconds: 30,
  aspectRatio: "16:9",
  clips: [
    { path: "/tmp/one.mp4", durationSeconds: 15 },
    { path: "/tmp/two.mp4", durationSeconds: 15 },
  ],
};

test("accepts a 30-minute render made from 15-second clips", () => {
  const clips = Array.from({ length: 120 }, (_, index) => ({
    path: "/tmp/clip-" + index + ".mp4",
    durationSeconds: 15,
  }));
  const result = validateRenderManifest({
    targetDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
    clips,
    aspectRatio: "16:9",
  });
  assert.equal(result.clips.length, 120);
  assert.equal(result.targetDurationSeconds, 1800);
});

test("rejects a target longer than 30 minutes", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    targetDurationSeconds: 1801,
  }), /between 1 and 1800/);
});

test("rejects when source clips do not cover the requested duration", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    targetDurationSeconds: 31,
  }), /less than the requested/);
});

test("accepts square output and rejects unsupported aspect ratios", () => {
  assert.equal(validateRenderManifest({ ...base, aspectRatio: "1:1" }).aspectRatio, "1:1");
  assert.throws(() => validateRenderManifest({
    ...base,
    aspectRatio: "4:3",
  }), /Aspect ratio/);
});

test("rejects malformed subtitle cues", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    subtitles: {
      enabled: true,
      language: "uz",
      cues: [{ startMs: 500, endMs: 100, text: "invalid" }],
    },
  }), /invalid timing/);
});

test("creates positioned subtitle events in ASS format", () => {
  const ass = buildAssDocument(
    [{ startMs: 0, endMs: 1500, text: "Salom\nCREOVA" }],
    { position: "custom", customX: 0.25, customY: 0.75, fontSize: 40 },
    { width: 1920, height: 1080 },
  );
  assert.match(ass, /PlayResX: 1920/);
  assert.match(ass, /Style: Default,Arial,40/);
  assert.match(ass, /\\pos\(480,810\)/);
  assert.match(ass, /Salom\\NCREOVA/);
});

test("formats subtitle timestamps to centiseconds", () => {
  assert.equal(formatAssTimestamp(1500), "0:00:01.50");
});

test("rejects manifests with more than 120 source clips", () => {
  const clips = Array.from({ length: 121 }, (_, index) => ({
    path: "/tmp/clip-" + index + ".mp4",
    durationSeconds: 1,
  }));
  assert.throws(() => validateRenderManifest({
    targetDurationSeconds: 120,
    clips,
    aspectRatio: "16:9",
  }), /between 1 and 120 video clips/);
});

test("keeps all 48 subtitle languages enabled in the renderer", () => {
  assert.equal(SUPPORTED_SUBTITLE_LANGUAGES.length, 48);
  assert.equal(new Set(SUPPORTED_SUBTITLE_LANGUAGES).size, 48);
  for (const language of SUPPORTED_SUBTITLE_LANGUAGES) {
    const result = validateRenderManifest({
      ...base,
      subtitles: {
        enabled: true,
        language,
        cues: [{ startMs: 0, endMs: 1000, text: "Subtitle test" }],
      },
    });
    assert.equal(result.subtitles.language, language);
  }
});

test("keeps the CREOVA export watermark text fixed", () => {
  assert.equal(WATERMARK_TEXT, "CREOVA");
});
