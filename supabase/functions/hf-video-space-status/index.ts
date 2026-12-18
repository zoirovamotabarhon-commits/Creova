import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const HF_TOKEN = Deno.env.get("HF_TOKEN") ?? "";
const SPACE = "https://zerogpu-aoti-wan2-2-fp8da-aoti.hf.space";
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
    return reply({ success: false, tokenConfigured: false, error: "HF_TOKEN is not configured in Supabase Secrets." }, 503);
  }

  try {
    const response = await fetch(SPACE + "/gradio_api/info", {
      headers: { Authorization: "Bearer " + HF_TOKEN },
      signal: AbortSignal.timeout(15000),
    });
    const raw = await response.text();
    if (!response.ok) {
      console.error("Hugging Face Space schema request failed:", response.status);
      return reply({
        success: false,
        tokenConfigured: true,
        spaceReachable: false,
        httpStatus: response.status,
        error: response.status === 401 || response.status === 403
          ? "Hugging Face rejected the token or Space access."
          : "Hugging Face Space API schema is temporarily unavailable.",
      }, 502);
    }

    let info: Record<string, unknown>;
    try {
      info = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return reply({ success: false, tokenConfigured: true, spaceReachable: true, error: "Space returned an unexpected API schema." }, 502);
    }

    const endpoints = info.named_endpoints && typeof info.named_endpoints === "object"
      ? Object.keys(info.named_endpoints as Record<string, unknown>)
      : [];
    return reply({
      success: true,
      tokenConfigured: true,
      spaceReachable: true,
      space: "zerogpu-aoti/wan2-2-fp8da-aoti",
      apiEndpoints: endpoints,
      inferenceStarted: false,
      message: "Hugging Face credentials and Space API schema were checked. No video generation was started.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network check failed.";
    console.error("Hugging Face status check failed:", message);
    return reply({
      success: false,
      tokenConfigured: true,
      spaceReachable: false,
      error: "Could not reach Hugging Face Space API.",
    }, 502);
  }
});
