import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { renderVideo } from "../src/renderer.mjs";

function commandAvailable(name) {
  const result = spawnSync(name, ["-version"], { encoding: "utf8" });
  return result.status === 0;
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(result.stderr || command + " failed.");
  }
  return result.stdout;
}

test("FFmpeg merges source clips, burns timed subtitles and CREOVA watermark into MP4", async (t) => {
  if (!commandAvailable("ffmpeg") || !commandAvailable("ffprobe")) {
    t.skip("FFmpeg/ffprobe are not installed in this environment.");
    return;
  }

  const root = await mkdtemp(path.join(os.tmpdir(), "creova-render-integration-"));
  try {
    const workDir = path.join(root, "work");
    const firstClip = path.join(root, "first.mp4");
    const secondClip = path.join(root, "second.mp4");
    const output = path.join(root, "final.mp4");

    const sourceArgs = (color, destination) => [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "lavfi", "-i", "color=c=" + color + ":s=320x180:r=30:d=1",
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-t", "1", "-c:v", "libx264", "-preset", "ultrafast",
      "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", destination,
    ];
    run("ffmpeg", sourceArgs("blue", firstClip));
    run("ffmpeg", sourceArgs("red", secondClip));

    const result = await renderVideo({
      targetDurationSeconds: 2,
      aspectRatio: "16:9",
      clips: [
        { path: firstClip, durationSeconds: 1 },
        { path: secondClip, durationSeconds: 1 },
      ],
      subtitles: {
        enabled: true,
        language: "en",
        cues: [{ startMs: 0, endMs: 1000, text: "CREOVA subtitle integration" }],
        style: { position: "bottom", fontSize: 28 },
      },
    }, workDir, output);

    const info = JSON.parse(run("ffprobe", [
      "-v", "error", "-show_entries", "format=duration:stream=codec_type",
      "-of", "json", output,
    ]));
    const outputStat = await stat(output);
    assert.ok(outputStat.size > 1000);
    assert.equal(result.clipCount, 2);
    assert.equal(result.subtitlesBurnedIn, true);
    assert.equal(result.watermarkBurnedIn, true);
    assert.ok(Math.abs(Number(info.format.duration) - 2) < 0.15);
    assert.ok(info.streams.some((stream) => stream.codec_type === "video"));
    assert.ok(info.streams.some((stream) => stream.codec_type === "audio"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
