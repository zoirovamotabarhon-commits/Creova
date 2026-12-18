import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VIDEO_DURATION_SECONDS,
  SUPPORTED_SUBTITLE_LANGUAGES,
  WATERMARK_TEXT,
  buildWatermarkFilter,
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

test("accepts a 15-minute render made from 15-second clips", () => {
  const clips = Array.from({ length: 113 }, (_, index) => ({
    path: "/tmp/clip-" + index + ".mp4",
    durationSeconds: 8,
  }));
  const result = validateRenderManifest({
    targetDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
    clips,
    aspectRatio: "16:9",
  });
  assert.equal(result.clips.length, 113);
  assert.equal(result.targetDurationSeconds, 900);
});

test("rejects a target longer than 15 minutes", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    targetDurationSeconds: 901,
  }), /between 1 and 900/);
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

test("burns the CREOVA watermark continuously from the first frame to the final timeline", () => {
  const filter = buildWatermarkFilter(900);
  assert.match(filter, /text='CREOVA'/);
  assert.match(filter, /x=w-tw-28:y=h-th-28/);
  assert.match(filter, /enable='between\(t,0,900\)'/);
  assert.throws(() => buildWatermarkFilter(901), /between 1 and 900/);
});

test("rejects overlapping or out-of-range subtitle cues", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    subtitles: {
      enabled: true,
      language: "en",
      cues: [
        { startMs: 0, endMs: 2000, text: "First" },
        { startMs: 1500, endMs: 2500, text: "Overlap" },
      ],
    },
  }), /overlapping/);

  assert.throws(() => validateRenderManifest({
    ...base,
    subtitles: {
      enabled: true,
      language: "en",
      cues: [{ startMs: 29000, endMs: 31000, text: "Past end" }],
    },
  }), /out-of-range/);
});

test("rejects non-integer subtitle timing and excessive cue counts", () => {
  assert.throws(() => validateRenderManifest({
    ...base,
    subtitles: {
      enabled: true,
      language: "en",
      cues: [{ startMs: 0.5, endMs: 1000, text: "Fractional" }],
    },
  }), /out-of-range/);

  assert.throws(() => validateRenderManifest({
    ...base,
    subtitles: {
      enabled: true,
      language: "en",
      cues: Array.from({ length: 10001 }, (_, index) => ({
        startMs: index * 2,
        endMs: index * 2 + 1,
        text: "Cue",
      })),
    },
  }), /10000/);
});
