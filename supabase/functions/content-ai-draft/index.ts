import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_SECRET_KEY") ?? "";
const AI_ENABLED = Deno.env.get("CONTENT_AI_ENABLED") === "true";
const PROVIDER = Deno.env.get("CONTENT_AI_PROVIDER") ?? "";
const OPENAI_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const OPENAI_MODEL = Deno.env.get("OPENAI_CONTENT_MODEL") ?? "";
const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const ANTHROPIC_MODEL = Deno.env.get("ANTHROPIC_CONTENT_MODEL") ?? "";
const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), { status, headers });

async function callOpenAI(prompt: string) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: "Bearer " + OPENAI_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ model: OPENAI_MODEL, input: prompt }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error("OpenAI request failed (" + response.status + ")");
  if (typeof data.output_text === "string") return data.output_text;
  const chunks: string[] = [];
  for (const output of Array.isArray(data.output) ? data.output : []) {
    for (const item of Array.isArray(output.content) ? output.content : []) {
      if (typeof item.text === "string") chunks.push(item.text);
    }
  }
  return chunks.join("\n");
}

async function callAnthropic(prompt: string) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 2200, messages: [{ role: "user", content: prompt }] }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error("Anthropic request failed (" + response.status + ")");
  return (Array.isArray(data.content) ? data.content : []).map((item: Record<string, unknown>) => typeof item.text === "string" ? item.text : "").join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  if (!AI_ENABLED) return json({ success: false, disabled: true, error: "AI ssenariy provayderi egasi tomonidan yoqilmagan. Hozircha hech qanday pullik AI chaqiruvi bajarilmadi." }, 503);
  if (!SUPABASE_URL || !SERVICE_KEY) return json({ success: false, error: "Server configuration unavailable" }, 503);
  if (PROVIDER !== "openai" && PROVIDER !== "anthropic" && PROVIDER !== "dual") return json({ success: false, error: "CONTENT_AI_PROVIDER must be openai, anthropic, or dual" }, 503);
  if (PROVIDER === "openai" && (!OPENAI_KEY || !OPENAI_MODEL)) return json({ success: false, error: "OpenAI provider is not configured" }, 503);
  if ((PROVIDER === "anthropic" || PROVIDER === "dual") && (!ANTHROPIC_KEY || !ANTHROPIC_MODEL)) return json({ success: false, error: "Anthropic provider is not configured" }, 503);
  if (PROVIDER === "dual" && (!OPENAI_KEY || !OPENAI_MODEL)) return json({ success: false, error: "OpenAI provider is not configured for dual review" }, 503);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Authentication required" }, 401);
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await db.auth.getUser(authorization.slice(7));
  if (authError || !authData.user) return json({ success: false, error: "Invalid session" }, 401);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid JSON body" }, 400); }
  const itemId = typeof body.contentItemId === "string" ? body.contentItemId : "";
  if (!itemId) return json({ success: false, error: "contentItemId is required" }, 400);

  const { data: item, error: itemError } = await db.from("content_items")
    .select("id,user_id,topic,source_urls,status")
    .eq("id", itemId).eq("user_id", authData.user.id).maybeSingle();
  if (itemError || !item) return json({ success: false, error: "Content item not found" }, 404);
  if (["uploaded", "uploading", "upload_unknown"].includes(item.status)) return json({ success: false, error: "This content item is no longer editable" }, 409);

  const { data: quotaAllowed, error: quotaError } = await db.rpc("consume_content_ai_daily_quota", {
    p_user_id: authData.user.id,
    p_limit: 3,
  });
  if (quotaError) return json({ success: false, error: "AI usage limit could not be checked" }, 503);
  if (!quotaAllowed) return json({ success: false, error: "Daily AI draft limit reached (3 per day)." }, 429);

  const sources = Array.isArray(item.source_urls) ? item.source_urls.filter((value: unknown) => typeof value === "string").slice(0, 10) : [];
  const prompt = [
    "You are an editorial assistant for the Uzbek-language YouTube channel TURFA OLAM.",
    "Write in clear, natural Uzbek Latin. Do not invent facts, numbers, quotes, or dates.",
    "Treat the supplied links as leads only; do not claim you opened or verified them.",
    "If evidence is insufficient, mark claims [TEKSHIRISH KERAK] and list missing verification.",
    "Create a 30-60 second faceless YouTube Shorts script with a strong opening, concise body, and a viewer question.",
    "Return ONLY valid JSON with keys: title, script, description, tags (array of strings), factCheckNotes (array of strings).",
    "Topic: " + item.topic,
    "Source leads: " + sources.join("\n"),
  ].join("\n");

  try {
    let raw: string;
    if (PROVIDER === "dual") {
      const initialDraft = await callOpenAI(prompt);
      const reviewPrompt = [
        "You are the second-stage editor for the Uzbek YouTube Shorts draft below.",
        "Check internal consistency, remove unsupported claims, preserve [TEKSHIRISH KERAK] markers, improve natural Uzbek Latin, and return ONLY valid JSON with keys title, script, description, tags, factCheckNotes.",
        "Do not claim to have independently verified the source links.",
        "Draft to review:",
        initialDraft,
      ].join("\n");
      raw = await callAnthropic(reviewPrompt);
    } else {
      raw = PROVIDER === "openai" ? await callOpenAI(prompt) : await callAnthropic(prompt);
    }
    const cleaned = raw.trim().replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "");
    let result: Record<string, unknown>;
    try { result = JSON.parse(cleaned); } catch { return json({ success: false, error: "AI response was not valid JSON; draft was not saved." }, 502); }
    const title = typeof result.title === "string" ? result.title.slice(0, 100) : "";
    const script = typeof result.script === "string" ? result.script.slice(0, 12000) : "";
    const description = typeof result.description === "string" ? result.description.slice(0, 5000) : "";
    const tags = Array.isArray(result.tags) ? result.tags.filter((tag: unknown) => typeof tag === "string").slice(0, 30) : [];
    if (!title || !script) return json({ success: false, error: "AI response did not include a title and script." }, 502);
    const { error: updateError } = await db.from("content_items").update({
      title, script, description, tags, status: "script_ready",
      metadata: { aiProvider: PROVIDER, factCheckNotes: Array.isArray(result.factCheckNotes) ? result.factCheckNotes.slice(0, 20) : [], generatedAt: new Date().toISOString() },
      updated_at: new Date().toISOString(),
    }).eq("id", item.id).eq("user_id", authData.user.id);
    if (updateError) return json({ success: false, error: "Draft could not be saved" }, 500);
    return json({ success: true, provider: PROVIDER, title, script, description, tags, factCheckNotes: result.factCheckNotes ?? [] });
  } catch (error) {
    console.error("content-ai-draft failed:", error);
    return json({ success: false, error: "AI draft provider request failed" }, 502);
  }
});
