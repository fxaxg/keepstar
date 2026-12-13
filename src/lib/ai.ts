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

export async function generateMemorySummary(
  cfg: AiConfig,
  repo: RepoRecord,
  readmeExcerpt: string,
  locale: LocaleCode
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

  const body = {
    model: cfg.model.trim(),
    temperature: 0.5,
    max_tokens: 180,
    messages: [
      { role: "system", content: locale === "zh-CN" ? SYSTEM_PROMPT_ZH : SYSTEM_PROMPT_EN },
      { role: "user", content: userPayload },
    ],
  };

  const endpoint = `${cfg.baseUrl.trim().replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  let resp: Response;
  try {
    resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    resp = await fetch("/api/ai/proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        baseUrl: cfg.baseUrl.trim(),
        apiKey: cfg.apiKey.trim(),
        payload: body,
      }),
    });
  }

  if (!resp.ok) {
    throw new Error(`AI API error (${resp.status})`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content
    ?.trim()
    .replace(/^["「]|["」]$/g, "");
  if (!content) throw new Error("Empty AI response");
  return content;
}
