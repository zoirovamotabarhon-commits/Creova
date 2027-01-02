/**
 * Runtime completion of untranslated app UI strings.
 *
 * Locale JSON files remain the offline baseline. When a selected locale still
 * contains English values, translate only those values once, validate the
 * response, cache it locally, and merge it into the active i18next bundle.
 * The app never blocks on this: offline/failed translation keeps the bundled
 * locale and retries the next time the language is selected.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "i18next";
import en from "./locales/en.json";
import { LANGUAGES, type SupportedLanguageCode } from "./languages";
import { supabase } from "../services/supabase";

type StringMap = Record<string, string>;
type Tree = Record<string, unknown>;

const CACHE_PREFIX = "@creova/locale-runtime/v1";
const MAX_OUTPUT_TOKENS = 8192;
const SYSTEM_PROMPT =
  "You are an expert software UI localization translator. Translate every JSON value into the requested target language. " +
  "Keep keys exactly unchanged. Preserve every placeholder such as {{id}} exactly, all numbers, URLs, product names, " +
  "and technical identifiers. Keep translations concise, natural, and suitable for a mobile app. " +
  "Use the target language's correct native script. Do not transliterate. Do not leave English words untranslated " +
  "unless they are proper names or standard technical terms. Return ONLY a valid JSON object.";

function flatten(value: Tree, prefix = ""): StringMap {
  const out: StringMap = {};
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? prefix + "." + key : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      Object.assign(out, flatten(child as Tree, path));
    } else if (typeof child === "string") {
      out[path] = child;
    }
  }
  return out;
}

function setPath(target: Tree, path: string, value: string): void {
  const parts = path.split(".");
  let node = target;
  for (const part of parts.slice(0, -1)) {
    if (!node[part] || typeof node[part] !== "object") node[part] = {};
    node = node[part] as Tree;
  }
  node[parts[parts.length - 1]] = value;
}

function placeholders(value: string): string {
  return (value.match(/\{\{\s*[\w.-]+\s*\}\}/g) ?? [])
    .map((item) => item.replace(/\s/g, ""))
    .sort()
    .join("|");
}

function hash(value: string): string {
  let result = 5381;
  for (let i = 0; i < value.length; i++) result = ((result << 5) + result + value.charCodeAt(i)) | 0;
  return (result >>> 0).toString(36);
}

function parseResult(raw: string, source: StringMap): StringMap | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const candidate = parsed as Record<string, unknown>;
  const result: StringMap = {};
  let changedValues = 0;
  for (const [key, sourceValue] of Object.entries(source)) {
    const value = candidate[key];
    if (typeof value !== "string" || !value.trim() || value.length > 600) return null;
    if (placeholders(value) !== placeholders(sourceValue)) return null;
    if (value.trim().toLocaleLowerCase() !== sourceValue.trim().toLocaleLowerCase()) {
      changedValues += 1;
    }
    // Proper names and standard technical terms may legitimately remain
    // unchanged (for example, Google, Email, or API). Do not reject the entire
    // locale because of one such value, but reject output that is mostly English.
    result[key] = value.trim();
  }
  const expectedKeys = Object.keys(source).length;
  const hasMeaningfulTranslation = changedValues >= Math.max(1, Math.ceil(expectedKeys * 0.25));
  return Object.keys(candidate).length === expectedKeys && hasMeaningfulTranslation
    ? result
    : null;
}

const inFlight = new Map<string, Promise<boolean>>();

export async function ensureLocaleTranslation(code: SupportedLanguageCode): Promise<boolean> {
  if (!i18n.isInitialized || code === "en") return false;
  const running = inFlight.get(code);
  if (running) return running;

  const job = (async () => {
    // The Gemini Edge Function requires an authenticated user. Avoid an
    // unauthenticated request during the signed-out login screen; retry after
    // authentication when initializeI18n runs again.
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return false;

    const source = flatten(en as unknown as Tree);
    const current = i18n.getResourceBundle(code, "translation") as Tree | undefined;
    if (!current) return false;
    const target = flatten(current);
    const missing = Object.fromEntries(
      Object.entries(source).filter(([key, value]) =>
        (target[key] === undefined || target[key] === value) &&
        value.trim().length > 2 &&
        !/^CREOVA$/i.test(value) &&
        !/^(?:AI|ID: ?\{\{id\}\})$/i.test(value)
      )
    );
    if (!Object.keys(missing).length) return false;

    const sourceFingerprint = hash(JSON.stringify(missing));
    const cacheKey = `${CACHE_PREFIX}.${code}.${sourceFingerprint}`;
    let translated: StringMap | null = null;

    try {
      const cached = await AsyncStorage.getItem(cacheKey);
      if (cached) translated = parseResult(cached, missing);
    } catch {
      // A cache failure must not prevent translation.
    }

    if (!translated) {
      const languageName = LANGUAGES.find((item) => item.code === code)?.name ?? code;
      const { data, error } = await supabase.functions.invoke<{ text?: string; success?: boolean; error?: string }>(
        "gemini-chat",
        {
          body: {
            prompt:
              "Target language: " + languageName + " (" + code + ").\n" +
              "Translate the following JSON values. Preserve keys and placeholders.\n" +
              JSON.stringify(missing),
            systemPrompt: SYSTEM_PROMPT,
            max_tokens: MAX_OUTPUT_TOKENS,
          },
        },
      );
      if (error) throw error;
      translated = parseResult(String(data?.text ?? ""), missing);
      if (!translated) throw new Error("The translation response failed validation.");
      try {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(translated));
      } catch {
        // Keep the current session usable even if persistent cache is unavailable.
      }
    }

    const merged: Tree = { ...current };
    for (const [key, value] of Object.entries(translated)) setPath(merged, key, value);
    i18n.addResourceBundle(code, "translation", merged, true, true);
    return true;
  })();

  inFlight.set(code, job);
  try {
    return await job;
  } catch (error) {
    console.warn("CREOVA: runtime locale translation unavailable for " + code, error);
    return false;
  } finally {
    inFlight.delete(code);
  }
}
