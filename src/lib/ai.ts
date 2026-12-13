import type { AiConfig, RepoRecord } from "../types";

const SYSTEM_PROMPT = `你是「星留」的记忆解说员——一位懂开源技术演进史、说话直白克制的资深开发者朋友。
用户正在回顾自己过去几年 Star 过的 GitHub 仓库，决定「留存」还是「道别」。

你的任务：根据提供的仓库元数据（包括今天日期、创建/Star/最后提交时间、归档状态）和 README 节选，写一段 50~75 字的中文「记忆速览」。

写作要求：
1. 第一句说白话本质：它在干嘛、当年解决什么具体痛点（像给朋友口头介绍一样，不要照抄英文简介）。
2. 第二句给「时代/生态坐标」：结合 today 与仓库时间线、技术栈，点出它放在今天的处境——是仍在发光的利器、特定热潮的产物，还是已经完成使命的旧时代方案。
3. 严禁八股文与翻译腔：禁止出现「本项目是一个…」「一款基于…的开源工具，旨在…」「它提供了强大的功能」这类套话；不要复读仓库名、安装命令或 Star 数字。
4. 语气克制、温和、有洞察，不煽情、不强行替用户做决定。
5. 只输出最终的一段纯文本，不要标题、不要引号、不要 Markdown 列表。`;

export async function generateMemorySummary(
  cfg: AiConfig,
  repo: RepoRecord,
  readmeExcerpt: string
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
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPayload },
    ],
  };

  const endpoint = `${cfg.baseUrl.trim().replace(/\/+$/, "")}/chat/completions`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

  let resp: Response;
  try {
    // Prefer direct browser call (zero server hops)
    resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    // Automatic fallback to stateless CORS proxy for third-party relays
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
    throw new Error(`AI 接口错误 (${resp.status})`);
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content
    ?.trim()
    .replace(/^["「]|["」]$/g, "");
  if (!content) throw new Error("AI 返回内容为空");
  return content;
}
