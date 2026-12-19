import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SUPABASE_SECRET_KEY") ?? "";

const FEEDS = [
  { name: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "DW Top Stories", url: "https://rss.dw.com/rdf/rss-en-all" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
];

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const expression = new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i");
  return decodeXml(block.match(expression)?.[1] ?? "");
}

function normalizeTitle(value: string): Set<string> {
  const stopWords = new Set(["the", "and", "for", "with", "from", "this", "that", "what", "how", "why", "about"]);
  return new Set(value.toLowerCase().normalize("NFKC").replace(/[^\\p{L}\\p{N}]+/gu, " ")
    .split(/\\s+/).filter((word) => word.length > 2 && !stopWords.has(word)));
}

function titleSimilarity(left: string, right: string): number {
  const a = normalizeTitle(left);
  const b = normalizeTitle(right);
  if (!a.size || !b.size) return 0;
  const intersection = [...a].filter((word) => b.has(word)).length;
  return intersection / new Set([...a, ...b]).size;
}

async function readFeed(feed: { name: string; url: string }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(feed.url, {
      headers: { "Accept": "application/rss+xml, application/xml, text/xml" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Feed HTTP " + response.status);
    const xml = await response.text();
    const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
    const items = blocks.slice(0, 15).map((block) => {
      const link = tag(block, "link") || (block.match(/<link[^>]+href=["']([^"']+)/i)?.[1] ?? "");
      return {
        source: feed.name,
        title: tag(block, "title"),
        link: link.trim(),
        publishedAt: tag(block, "pubDate") || tag(block, "dc:date"),
        summary: tag(block, "description").slice(0, 500),
      };
    }).filter((item) => item.title && item.link.startsWith("http"));
    return { source: feed.name, ok: true, items };
  } catch (error) {
    return {
      source: feed.name,
      ok: false,
      error: error instanceof Error ? error.message : "Feed unavailable",
      items: [],
    };
  } finally {
    clearTimeout(timeout);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEADERS });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);
  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      return json({ success: false, error: "Server configuration unavailable" }, 503);
    }
    const authorization = req.headers.get("Authorization") ?? "";
    if (!authorization.startsWith("Bearer ")) {
      return json({ success: false, error: "Authentication required" }, 401);
    }
    const client = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await client.auth.getUser(authorization.slice(7));
    if (error || !data.user) return json({ success: false, error: "Invalid session" }, 401);

    const results = await Promise.all(FEEDS.map(readFeed));
    const { data: existingItems } = await client.from("content_items")
      .select("topic")
      .eq("user_id", data.user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    const existingTopics = (existingItems ?? []).map((item: { topic: string }) => item.topic);
    const articles = results.flatMap((result) => result.items)
      .sort((a, b) => {
        const aTime = Date.parse(a.publishedAt) || 0;
        const bTime = Date.parse(b.publishedAt) || 0;
        return bTime - aTime;
      })
      .slice(0, 30)
      .map((article) => ({
        ...article,
        duplicateRisk: existingTopics.some((topic: string) => titleSimilarity(article.title, topic) >= 0.65),
      }));

    return json({
      success: true,
      articles,
      feeds: results.map(({ source, ok, error: feedError }) => ({
        source, ok, ...(feedError ? { error: feedError } : {}),
      })),
      verificationNote: "These are unverified RSS leads, not fact-checked claims. Verify important facts against at least two independent sources before scripting.",
    });
  } catch (error) {
    console.error("content-research failed:", error);
    return json({ success: false, error: "Research feeds could not be loaded" }, 500);
  }
});
