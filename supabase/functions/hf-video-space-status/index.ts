import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Public metadata check only. No inference is started and no secrets are returned.
const HF_TOKEN = Deno.env.get("HF_TOKEN") ?? Deno.env.get("HUGGINGFACE_API_KEY") ?? "";
const SPACE_ID = "KingNish/wan2-2-fast";
const SPACE = "https://kingnish-wan2-2-fast.hf.space";
const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "GET") return reply({ success: false, error: "Method not allowed." }, 405);
  if (!HF_TOKEN) {
    return reply({ success: false, tokenConfigured: false, error: "HF_TOKEN or HUGGINGFACE_API_KEY is missing." }, 503);
  }

  try {
    const auth = { Authorization: "Bearer " + HF_TOKEN };
    const configResponse = await fetch(SPACE + "/config", {
      headers: auth,
      signal: AbortSignal.timeout(20000),
    });
    if (!configResponse.ok) {
      return reply({
        success: false, tokenConfigured: true, spaceReachable: false,
        httpStatus: configResponse.status,
        space: SPACE_ID,
        error: configResponse.status === 401 || configResponse.status === 403
          ? "Hugging Face rejected the token or Space access."
          : "The selected Hugging Face Space is starting, sleeping, or unavailable.",
      }, 502);
    }

    const config = await configResponse.json() as Record<string, unknown>;
    const dependencies = Array.isArray(config.dependencies) ? config.dependencies as Record<string, unknown>[] : [];
    const generate = dependencies.find((item) => item.api_name === "generate_video");
    const apiPrefix = typeof config.api_prefix === "string" ? config.api_prefix : "/gradio_api";
    const infoResponse = await fetch(SPACE + apiPrefix + "/info", {
      headers: auth,
      signal: AbortSignal.timeout(20000),
    });

    let endpoints: string[] = [];
    let schemaAvailable = false;
    if (infoResponse.ok) {
      const info = await infoResponse.json() as Record<string, unknown>;
      if (info.named_endpoints && typeof info.named_endpoints === "object") {
        endpoints = Object.keys(info.named_endpoints as Record<string, unknown>);
        schemaAvailable = true;
      }
    }
    if (!endpoints.length) {
      endpoints = dependencies
        .map((item) => typeof item.api_name === "string" ? "/" + item.api_name : "")
        .filter(Boolean);
    }

    const hasTextToVideo = Boolean(generate);
    return reply({
      success: hasTextToVideo,
      tokenConfigured: true,
      spaceReachable: true,
      space: SPACE_ID,
      runtimeStatus: config.host ? "running" : "available",
      apiSchemaAvailable: schemaAvailable,
      apiEndpoints: endpoints,
      textToVideoEndpoint: hasTextToVideo ? "/generate_video" : null,
      textToVideoInputs: hasTextToVideo ? 10 : null,
      inferenceStarted: false,
      message: hasTextToVideo
        ? "Space is reachable and exposes the text-to-video endpoint. No generation has been started."
        : "Space is reachable, but the expected text-to-video endpoint was not found.",
    }, hasTextToVideo ? 200 : 502);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network check failed.";
    console.error("Hugging Face Space status check failed:", message);
    return reply({
      success: false, tokenConfigured: true, spaceReachable: false,
      space: SPACE_ID, error: "Could not reach the selected Hugging Face Space API.",
    }, 502);
  }
});
