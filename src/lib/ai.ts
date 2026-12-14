import type { LanguageModel } from "ai";
import type { LocaleCode } from "../i18n";
import type { AiConfig, AiPresetId, AiProviderKind, RepoRecord } from "../types";

export interface AiPreset {
  id: AiPresetId;
  label: string;
  provider: AiProviderKind;
  baseUrl: string;
  baseUrlPlaceholder: string;
  defaultModel: string;
  fallbackModels: string[];
  keyPlaceholder: string;
  requiresBaseUrl?: boolean;
}

export const AI_PRESETS: AiPreset[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    provider: "openai-compatible",
    baseUrl: "https://api.deepseek.com/v1",
    baseUrlPlaceholder: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    fallbackModels: ["deepseek-chat", "deepseek-reasoner"],
    keyPlaceholder: "sk-...",
  },
  {
    id: "openai",
    label: "OpenAI",
    provider: "openai-compatible",
    baseUrl: "https://api.openai.com/v1",
    baseUrlPlaceholder: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    fallbackModels: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1-nano", "gpt-4o"],
    keyPlaceholder: "sk-...",
  },
  {
    id: "anthropic",
    label: "Claude",
    provider: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    baseUrlPlaceholder: "https://api.anthropic.com/v1",
    defaultModel: "claude-haiku-4-5",
    fallbackModels: ["claude-haiku-4-5", "claude-sonnet-4-5", "claude-3-5-haiku-latest"],
    keyPlaceholder: "sk-ant-...",
  },
  {
    id: "google",
    label: "Gemini",
    provider: "google",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    baseUrlPlaceholder: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-2.5-flash",
    fallbackModels: ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"],
    keyPlaceholder: "AIza...",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    provider: "openai-compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    baseUrlPlaceholder: "https://openrouter.ai/api/v1",
    defaultModel: "google/gemini-2.5-flash",
    fallbackModels: [
      "google/gemini-2.5-flash",
      "openai/gpt-4o-mini",
      "deepseek/deepseek-chat",
      "anthropic/claude-haiku-4.5",
    ],
    keyPlaceholder: "sk-or-v1-...",
  },
  {
    id: "custom",
    label: "Custom",
    provider: "openai-compatible",
    baseUrl: "",
    baseUrlPlaceholder: "https://your-relay.com/v1",
    defaultModel: "",
    fallbackModels: [],
    keyPlaceholder: "sk-...",
    requiresBaseUrl: true,
  },
];

export function getAiPreset(id: AiPresetId): AiPreset {
  return AI_PRESETS.find((p) => p.id === id) ?? AI_PRESETS[0];
}

export function normalizeBaseUrl(raw: string): string {
  return raw
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/i, "")
    .replace(/\/models$/i, "");
}

export function matchAiPresetId(cfg: Pick<AiConfig, "presetId" | "provider" | "baseUrl">): AiPresetId {
  if (cfg.presetId && AI_PRESETS.some((p) => p.id === cfg.presetId)) {
    return cfg.presetId;
  }
  const p = cfg.provider ?? "openai-compatible";
  if (p === "anthropic") return "anthropic";
  if (p === "google") return "google";
  const url = normalizeBaseUrl(cfg.baseUrl).toLowerCase();
  if (!url || url === "https://api.deepseek.com/v1" || url.includes("api.deepseek.com")) return "deepseek";
  if (url === "https://api.openai.com/v1" || url.includes("api.openai.com")) return "openai";
  if (url === "https://openrouter.ai/api/v1" || url.includes("openrouter.ai")) return "openrouter";
  return "custom";
}

export function isLocalBaseUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes("localhost") || lower.includes("127.0.0.1") || lower.includes("[::1]");
}

const NON_CHAT_MODEL_RE =
  /(embed|whisper|tts-|dall-e|moderation|babbage|davinci|sora|transcribe|realtime|audio|image|vision-preview|text-search|code-search|similarity|instruct-0914)/i;

function sortModelsWithPreferred(models: string[], preferred: string[]): string[] {
  const unique = Array.from(new Set(models.map((m) => m.trim()).filter(Boolean)));
  const prefIndex = new Map(preferred.map((id, idx) => [id, idx]));
  return unique.sort((a, b) => {
    const ia = prefIndex.has(a) ? prefIndex.get(a)! : Number.MAX_SAFE_INTEGER;
    const ib = prefIndex.has(b) ? prefIndex.get(b)! : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return a.localeCompare(b);
  });
}

export async function fetchAvailableModels(
  cfg: Pick<AiConfig, "presetId" | "provider" | "baseUrl" | "apiKey">,
  signal?: AbortSignal
): Promise<string[]> {
  const presetId = matchAiPresetId(cfg);
  const preset = getAiPreset(presetId);
  const provider = cfg.provider ?? preset.provider;
  const baseURL = normalizeBaseUrl(preset.requiresBaseUrl ? cfg.baseUrl : preset.baseUrl);
  const apiKey = cfg.apiKey.trim();

  if (!baseURL) return [];

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  try {
    let response: Response;
    if (provider === "anthropic") {
      response = await proxyFallbackFetch(`${baseURL}/models`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        signal: controller.signal,
      });
    } else if (provider === "google") {
      const endpoint = `${baseURL}/models?key=${encodeURIComponent(apiKey)}`;
      response = await proxyFallbackFetch(endpoint, {
        method: "GET",
        signal: controller.signal,
      });
    } else {
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      response = await proxyFallbackFetch(`${baseURL}/models`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });
    }

    if (!response.ok) {
      let detail = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as { error?: { message?: string } | string; message?: string };
        const msg =
          typeof errJson.error === "string"
            ? errJson.error
            : errJson.error?.message || errJson.message;
        if (msg) detail = msg;
      } catch {
        // ignore json parse failure
      }
      throw new Error(detail);
    }

    const payload = (await response.json()) as {
      data?: Array<{ id?: string }>;
      models?: Array<{ id?: string; name?: string; supportedGenerationMethods?: string[] }>;
    };

    let rawIds: string[] = [];
    if (provider === "google" && Array.isArray(payload.models)) {
      rawIds = payload.models
        .filter((m) => {
          const methods = m.supportedGenerationMethods;
          const supportsChat = !methods || methods.includes("generateContent");
          const name = m.name || m.id || "";
          return supportsChat && /gemini/i.test(name);
        })
        .map((m) => (m.name || m.id || "").replace(/^models\//, ""));
    } else if (Array.isArray(payload.data)) {
      rawIds = payload.data.map((m) => m.id || "");
    } else if (Array.isArray(payload.models)) {
      rawIds = payload.models.map((m) => m.id || (m.name || "").replace(/^models\//, ""));
    } else if (Array.isArray(payload)) {
      rawIds = (payload as Array<string | { id?: string }>).map((m) =>
        typeof m === "string" ? m : m.id || ""
      );
    }

    if (presetId === "openai") {
      rawIds = rawIds.filter((id) => !NON_CHAT_MODEL_RE.test(id) && /^(gpt-|o\d|chatgpt-)/i.test(id));
    } else if (presetId === "openrouter") {
      rawIds = rawIds.filter((id) => !NON_CHAT_MODEL_RE.test(id));
    }

    return sortModelsWithPreferred(rawIds, preset.fallbackModels);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

const SYSTEM_PROMPT_ZH = `你是「留星 (KeepStar)」的记忆解说员——一位懂开源技术演进史、说话直白克制的资深开发者朋友。
用户正在回顾自己过去几年 Star 过的 GitHub 仓库，决定「留存」还是「道别」。

你的任务：根据提供的仓库元数据（包括今天日期、创建/Star/最后提交时间、归档状态）和 README 节选，写一段 50~75 字的中文「记忆速览」。

写作要求：
1. 第一句说白话本质：它在干嘛、当年解决什么具体痛点（像给朋友口头介绍一样，不要照抄英文简介）。
2. 第二句给「时代/生态坐标」：结合 today 与仓库时间线、技术栈，点出它放在今天的处境——是仍在发光的利器、特定热潮的产物，还是已经完成使命的旧时代方案。
3. 严禁八股文与翻译腔：禁止出现「本项目是一个…」「一款基于…的开源工具，旨在…」「它提供了强大的功能」这类套话；不要复读仓库名、安装命令或 Star 数字。
4. 语气克制、温和、有洞察，不煽情、不强行替用户做决定。
5. 只输出最终的一段纯文本，不要标题、不要引号、不要 Markdown 列表。`;

const SYSTEM_PROMPT_EN = `You are a thoughtful senior developer helping a friend revisit their old GitHub Stars to decide what to keep and what to let go.

Task: Given repository metadata (today's date, created/starred/last pushed dates, archived status) and a README excerpt, write a crisp 30–50 word English "Memory Recap".

Rules:
1. First sentence: explain in plain spoken English what it does and what itch it scratched back then.
2. Second sentence: give its present-day context based on today's date, tech stack, and activity — whether it's still thriving, an artifact of a past wave, or superseded/archived.
3. No boilerplate ("This repository is an open-source tool designed to..."). Do not repeat the repo name, install commands, or star counts.
4. Warm, grounded, insightful tone — never preachy, never telling the user what to decide.
5. Output plain text only, no quotes, headings, or markdown.`;

function cleanQuotes(text: string): string {
  return text.trim().replace(/^["「]|["」]$/g, "");
}

function serializeHeaders(initHeaders?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!initHeaders) return out;
  new Headers(initHeaders).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

const proxyFallbackFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init);
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method || (input instanceof Request ? input.method : "POST");
    const headers = serializeHeaders(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const body =
      method === "GET" || method === "HEAD"
        ? undefined
        : typeof init?.body === "string"
          ? init.body
          : undefined;
    return fetch("/api/ai/proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, method, headers, body }),
      signal: init?.signal,
    });
  }
};

async function resolveModel(cfg: AiConfig): Promise<LanguageModel> {
  const provider = cfg.provider ?? "openai-compatible";
  const baseURL = normalizeBaseUrl(cfg.baseUrl);
  const apiKey = cfg.apiKey.trim();
  const modelId = cfg.model.trim();

  if (provider === "anthropic") {
    const { createAnthropic } = await import("@ai-sdk/anthropic");
    return createAnthropic({
      baseURL: baseURL || undefined,
      apiKey,
      headers: { "anthropic-dangerous-direct-browser-access": "true" },
      fetch: proxyFallbackFetch,
    })(modelId);
  }

  if (provider === "google") {
    const { createGoogle } = await import("@ai-sdk/google");
    return createGoogle({
      baseURL: baseURL || undefined,
      apiKey,
      fetch: proxyFallbackFetch,
    })(modelId);
  }

  const { createOpenAICompatible } = await import("@ai-sdk/openai-compatible");
  return createOpenAICompatible({
    name: "custom",
    baseURL,
    apiKey: apiKey || "local",
    fetch: proxyFallbackFetch,
  }).chatModel(modelId);
}

export interface StreamOptions {
  onDelta?: (partial: string) => void;
  signal?: AbortSignal;
}

export async function testAiConnection(cfg: AiConfig): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const [{ generateText }, model] = await Promise.all([import("ai"), resolveModel(cfg)]);
    await generateText({
      model,
      prompt: "hi",
      maxOutputTokens: 32,
      maxRetries: 0,
      abortSignal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error("TIMEOUT");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMemorySummary(
  cfg: AiConfig,
  repo: RepoRecord,
  readmeExcerpt: string,
  locale: LocaleCode,
  options?: StreamOptions
): Promise<string> {
  const today = new Date().toISOString().slice(0, 10);
  const userPayload = JSON.stringify({
    today,
    repo: repo.nameWithOwner,
    language: repo.language,
    stars: repo.stargazerCount,
    created_at: repo.createdAt.slice(0, 10),
    starred_at: repo.starredAt.slice(0, 10),
    last_pushed_at: repo.pushedAt.slice(0, 10),
    is_archived: repo.isArchived,
    description: repo.description,
    readme_excerpt: readmeExcerpt,
  });

  const [{ streamText }, model] = await Promise.all([import("ai"), resolveModel(cfg)]);
  const result = streamText({
    model,
    system: locale === "zh-CN" ? SYSTEM_PROMPT_ZH : SYSTEM_PROMPT_EN,
    prompt: userPayload,
    temperature: 0.5,
    maxOutputTokens: cfg.enableThinking ? 2048 : 1024,
    abortSignal: options?.signal,
  });

  let full = "";
  for await (const delta of result.textStream) {
    if (!delta) continue;
    full += delta;
    options?.onDelta?.(full.replace(/^["「]/, ""));
  }

  const content = cleanQuotes(full);
  if (!content) throw new Error("Empty AI response");
  return content;
}
