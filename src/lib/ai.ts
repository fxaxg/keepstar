import type { LocaleCode } from "../i18n";
import type { AiConfig, RepoRecord } from "../types";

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

function buildDisableThinkingParams(baseUrl: string, model: string): Record<string, unknown> {
  const url = baseUrl.toLowerCase();
  const m = model.toLowerCase();
  if (url.includes("generativelanguage.googleapis.com") || m.includes("gemini") || m.startsWith("gpt-5") || /^o\d/.test(m)) {
    return { reasoning_effort: "none" };
  }
  if (url.includes("volces.com") || url.includes("ark.") || m.includes("doubao") || m.includes("glm")) {
    return { thinking: { type: "disabled" } };
  }
  return { enable_thinking: false };
}

async function sendCompletion(
  cfg: AiConfig,
  payload: Record<string, unknown>,
  signal?: AbortSignal
): Promise<Response> {
  const endpoint = `${cfg.baseUrl.trim().replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "text/event-stream, application/json",
  };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  try {
    return await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    return await fetch("/api/ai/proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: cfg.baseUrl.trim(),
        apiKey: cfg.apiKey.trim(),
        payload,
      }),
      signal,
    });
  }
}

export interface StreamOptions {
  onDelta?: (partial: string) => void;
  signal?: AbortSignal;
}

export async function testAiConnection(cfg: AiConfig): Promise<void> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const basePayload: Record<string, unknown> = {
      model: cfg.model.trim(),
      stream: false,
      messages: [{ role: "user", content: "hi" }],
    };
    let resp = await sendCompletion(cfg, { ...basePayload, max_tokens: 16 }, controller.signal);
    if (resp.status === 400 || resp.status === 422) {
      resp = await sendCompletion(cfg, basePayload, controller.signal);
    }
    if (!resp.ok) {
      let detail = "";
      try {
        const text = await resp.text();
        const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
        detail = typeof parsed.error === "string"
          ? parsed.error
          : parsed.error?.message || parsed.message || "";
      } catch {
        // Ignore non-JSON error bodies.
      }
      throw new Error(detail ? `HTTP ${resp.status}: ${detail}` : `HTTP ${resp.status}`);
    }
    const data = (await resp.json()) as { choices?: unknown[] };
    if (!Array.isArray(data?.choices)) {
      throw new Error("Invalid response format (missing choices)");
    }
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

  const baseBody: Record<string, unknown> = {
    model: cfg.model.trim(),
    temperature: 0.5,
    max_tokens: cfg.enableThinking ? 1024 : 220,
    stream: true,
    messages: [
      { role: "system", content: locale === "zh-CN" ? SYSTEM_PROMPT_ZH : SYSTEM_PROMPT_EN },
      { role: "user", content: userPayload },
    ],
  };

  const disableThinking = !cfg.enableThinking;
  const extraParams = disableThinking ? buildDisableThinkingParams(cfg.baseUrl, cfg.model) : {};

  let resp = await sendCompletion(cfg, { ...baseBody, ...extraParams }, options?.signal);

  // Some strict OpenAI-compatible endpoints reject provider-specific thinking flags with 400/422.
  if (disableThinking && (resp.status === 400 || resp.status === 422)) {
    resp = await sendCompletion(cfg, baseBody, options?.signal);
  }

  if (!resp.ok) {
    throw new Error(`AI API error (${resp.status})`);
  }

  const contentType = resp.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream") && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(dataStr) as {
            choices?: Array<{ delta?: { content?: string | null }; message?: { content?: string | null } }>;
          };
          const delta = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.message?.content;
          if (delta) {
            full += delta;
            options?.onDelta?.(full.replace(/^["「]/, ""));
          }
        } catch {
          // Ignore malformed keep-alive or partial SSE frames.
        }
      }
    }

    const content = cleanQuotes(full);
    if (!content) throw new Error("Empty AI response");
    return content;
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = cleanQuotes(data.choices?.[0]?.message?.content ?? "");
  if (!content) throw new Error("Empty AI response");
  options?.onDelta?.(content);
  return content;
}
