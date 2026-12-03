import { createServer } from "node:http";
import { Buffer } from "node:buffer";
import { createWriteStream } from "node:fs";
import { Transform } from "node:stream";
import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { validateRenderManifest } from "./renderer.mjs";

const PORT = Number(process.env.PORT ?? 8080);
const SUPABASE_URL = process.env.SUPABASE_URL ?? "";
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? "";
const WORKER_SECRET = process.env.VIDEO_RENDERER_SECRET ?? "";
const VIDEO_BUCKET = "videos";
const MAX_REQUEST_BYTES = 25 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 5 * 1024 * 1024 * 1024;
const MAX_SOURCE_BYTES = 5 * 1024 * 1024 * 1024;

function send(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_REQUEST_BYTES) {
      throw new Error("Render manifest is too large.");
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function assertConfiguration() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !WORKER_SECRET) {
    throw new Error("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and VIDEO_RENDERER_SECRET are required.");
  }
}

function assertWorkerAuth(req) {
  const authorization = req.headers.authorization ?? "";
  const expected = "Bearer " + WORKER_SECRET;
  if (authorization.length !== expected.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= authorization.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  return diff === 0;
}

async function supabaseRequest(pathname, init = {}) {
  const response = await fetch(new URL(pathname, SUPABASE_URL), {
    ...init,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      authorization: "Bearer " + SERVICE_ROLE_KEY,
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    throw new Error("Supabase request failed (" + response.status + "): " +
      (typeof data === "string" ? data : JSON.stringify(data)));
  }
  return data;
}

function assertClipUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("A clip URL is invalid."); }
  const supabaseHost = new URL(SUPABASE_URL).host;
  if (url.protocol !== "https:" || url.host !== supabaseHost ||
      !url.pathname.startsWith("/storage/v1/object/")) {
    throw new Error("Clip URLs must be signed URLs from this CREOVA Supabase project.");
  }
  return url;
}

async function downloadClip(url, outputPath, remainingBytes = MAX_SOURCE_BYTES) {
  if (!Number.isSafeInteger(remainingBytes) || remainingBytes <= 0) {
    throw new Error("The combined source clips exceed the 5 GB input limit.");
  }

  const response = await fetch(assertClipUrl(url));
  if (!response.ok || !response.body) {
    throw new Error("Could not download a source clip (" + response.status + ").");
  }
  const mime = response.headers.get("content-type") ?? "";
  if (!mime.includes("video/")) {
    throw new Error("A source clip URL did not return a video file.");
  }

  const contentLengthHeader = response.headers.get("content-length");
  const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
  if (contentLength !== null &&
      (!Number.isSafeInteger(contentLength) || contentLength <= 0 || contentLength > remainingBytes)) {
    throw new Error("A source clip exceeds the remaining 5 GB combined input limit.");
  }

  let downloadedBytes = 0;
  const byteLimit = new Transform({
    transform(chunk, _encoding, callback) {
      downloadedBytes += chunk.length;
      if (downloadedBytes > remainingBytes) {
        callback(new Error("The combined source clips exceed the 5 GB input limit."));
        return;
      }
      callback(null, chunk);
    },
  });

  await pipeline(response.body, byteLimit, createWriteStream(outputPath, { flags: "wx" }));
  if (downloadedBytes <= 0) {
    throw new Error("A source clip was empty.");
  }
  return downloadedBytes;
}

function base64(value) {
  return Buffer.from(value, "utf8").toString("base64");
}

async function uploadTus(filePath, objectPath) {
  const fileInfo = await stat(filePath);
  if (fileInfo.size <= 0 || fileInfo.size > MAX_OUTPUT_BYTES) {
    throw new Error("Rendered MP4 must be between 1 byte and 5 GB.");
  }

  const endpoint = new URL("/storage/v1/upload/resumable", SUPABASE_URL);
  const metadata = [
    "bucketName " + base64(VIDEO_BUCKET),
    "objectName " + base64(objectPath),
    "contentType " + base64("video/mp4"),
    "cacheControl " + base64("3600"),
  ].join(",");

  const created = await fetch(endpoint, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      authorization: "Bearer " + SERVICE_ROLE_KEY,
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(fileInfo.size),
      "Upload-Metadata": metadata,
      "x-upsert": "true",
    },
  });

  if (created.status !== 201) {
    throw new Error("Could not start resumable Storage upload (" + created.status + ").");
  }

  const location = created.headers.get("location");
  if (!location) throw new Error("Storage did not return a resumable upload URL.");
  const uploadUrl = new URL(location, SUPABASE_URL);
  if (uploadUrl.host !== new URL(SUPABASE_URL).host) {
    throw new Error("Storage returned an unexpected upload host.");
  }

  const handle = await (await import("node:fs/promises")).open(filePath, "r");
  try {
    const chunkSize = 6 * 1024 * 1024;
    let offset = 0;
    while (offset < fileInfo.size) {
      const length = Math.min(chunkSize, fileInfo.size - offset);
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await handle.read(buffer, 0, length, offset);
      if (bytesRead !== length) throw new Error("Could not read the rendered MP4 chunk.");

      const patched = await fetch(uploadUrl, {
        method: "PATCH",
        headers: {
          apikey: SERVICE_ROLE_KEY,
          authorization: "Bearer " + SERVICE_ROLE_KEY,
          "Tus-Resumable": "1.0.0",
          "Upload-Offset": String(offset),
          "Content-Type": "application/offset+octet-stream",
        },
        body: buffer,
      });

      if (patched.status !== 204) {
        throw new Error("Storage resumable upload failed at byte " + offset +
          " (" + patched.status + ").");
      }

      const nextOffset = Number(patched.headers.get("upload-offset"));
      if (!Number.isFinite(nextOffset) || nextOffset !== offset + bytesRead) {
        throw new Error("Storage returned an invalid resumable upload offset.");
      }
      offset = nextOffset;
    }
  } finally {
    await handle.close();
  }
}

async function createSignedUrl(objectPath) {
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const result = await supabaseRequest(
    "/storage/v1/object/sign/" + VIDEO_BUCKET + "/" + encodedPath,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expiresIn: 60 * 60 }),
    },
  );
  if (typeof result?.signedURL !== "string") {
    throw new Error("Supabase Storage did not return a signed URL.");
  }
  return new URL(result.signedURL, SUPABASE_URL).toString();
}

async function updateGeneration(generationId, userId, objectPath, signedUrl, manifest) {
  const rows = await supabaseRequest(
    "/rest/v1/generation_history?id=eq." + encodeURIComponent(generationId) +
      "&user_id=eq." + encodeURIComponent(userId) + "&type=eq.video&select=id,status,metadata",
  );
  const current = Array.isArray(rows) ? rows[0] : null;
  if (!current) throw new Error("Video generation record was not found for this user.");
  if (["completed", "failed", "cancelled"].includes(current.status)) {
    throw new Error("Video generation is already in a terminal state.");
  }

  const metadata = current.metadata && typeof current.metadata === "object"
    ? current.metadata
    : {};
  const response = await fetch(new URL(
    "/rest/v1/generation_history?id=eq." + encodeURIComponent(generationId) +
      "&user_id=eq." + encodeURIComponent(userId),
    SUPABASE_URL,
  ), {
    method: "PATCH",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      authorization: "Bearer " + SERVICE_ROLE_KEY,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      status: "completed",
      result_url: signedUrl,
      completed_at: new Date().toISOString(),
      metadata: {
        ...metadata,
        finalStorageBucket: VIDEO_BUCKET,
        finalStoragePath: objectPath,
        finalDurationSeconds: manifest.targetDurationSeconds,
        aspectRatio: manifest.aspectRatio,
        subtitleLanguage: manifest.subtitles.language,
        subtitlesBurnedIn: manifest.subtitles.enabled,
        watermarkBurnedIn: true,
        renderer: "creova-ffmpeg",
      },
    }),
  });

  if (!response.ok) {
    throw new Error("Could not mark the rendered video as completed (" + response.status + ").");
  }
}

async function handleRender(body) {
  const generationId = String(body.generationId ?? "");
  const userId = String(body.userId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(generationId) ||
      !/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new Error("Valid generationId and userId are required.");
  }

  const manifest = body.manifest;
  if (!manifest || !Array.isArray(manifest.clips)) {
    throw new Error("A render manifest with clip URLs is required.");
  }

  // Validate ownership and render limits before downloading large source files.
  const rows = await supabaseRequest(
    "/rest/v1/generation_history?id=eq." + encodeURIComponent(generationId) +
      "&user_id=eq." + encodeURIComponent(userId) + "&type=eq.video&select=id,status",
  );
  const generation = Array.isArray(rows) ? rows[0] : null;
  if (!generation) throw new Error("Video generation record was not found for this user.");
  if (!["queued", "processing"].includes(generation.status)) {
    throw new Error("Video generation is not in a renderable state.");
  }

  const checkedManifest = validateRenderManifest({
    ...manifest,
    clips: manifest.clips.map((clip) => ({
      ...clip,
      path: "pending-source-file",
    })),
  });
  for (const clip of manifest.clips) assertClipUrl(clip.url);

  const tempDir = await mkdtemp(path.join(os.tmpdir(), "creova-render-"));
  try {
    const localClips = [];
    let totalSourceBytes = 0;
    for (let index = 0; index < manifest.clips.length; index += 1) {
      const clip = manifest.clips[index];
      const localPath = path.join(tempDir, "source-" + String(index).padStart(4, "0") + ".mp4");
      const downloadedBytes = await downloadClip(
        clip.url,
        localPath,
        MAX_SOURCE_BYTES - totalSourceBytes,
      );
      totalSourceBytes += downloadedBytes;
      localClips.push({ path: localPath, durationSeconds: clip.durationSeconds });
    }

    const renderManifest = { ...checkedManifest, clips: localClips };
    const outputPath = path.join(tempDir, "creova-final.mp4");
    const rendered = await (await import("./renderer.mjs")).renderVideo(
      renderManifest,
      path.join(tempDir, "work"),
      outputPath,
    );

    const objectPath = userId + "/" + generationId + "/final.mp4";
    await uploadTus(outputPath, objectPath);
    const signedUrl = await createSignedUrl(objectPath);
    await updateGeneration(generationId, userId, objectPath, signedUrl, renderedManifest(renderManifest));

    return {
      success: true,
      generationId,
      videoUrl: signedUrl,
      durationSeconds: rendered.durationSeconds,
      subtitlesBurnedIn: rendered.subtitlesBurnedIn,
      watermarkBurnedIn: rendered.watermarkBurnedIn,
    };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function renderedManifest(manifest) {
  return {
    targetDurationSeconds: manifest.targetDurationSeconds,
    aspectRatio: manifest.aspectRatio,
    subtitles: {
      enabled: Boolean(manifest.subtitles?.enabled),
      language: manifest.subtitles?.language ?? "en",
    },
  };
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    return send(res, 200, { ok: true, service: "creova-video-renderer" });
  }
  if (req.method !== "POST" || req.url !== "/render") {
    return send(res, 404, { success: false, error: "Not found." });
  }

  try {
    assertConfiguration();
    if (!assertWorkerAuth(req)) {
      return send(res, 401, { success: false, error: "Unauthorized." });
    }

    const body = await readBody(req);
    const result = await handleRender(body);
    return send(res, 200, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Render failed.";
    console.error("Video render failed:", message);
    return send(res, 500, { success: false, error: message });
  }
});

assertConfiguration();
server.listen(PORT, "0.0.0.0", () => {
  console.log("CREOVA video renderer listening on port " + PORT);
});
