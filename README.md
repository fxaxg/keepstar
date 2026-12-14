<div align="center">

<img src="./docs/banner.png" alt="留星 KeepStar — 每一颗星，都是你在 GitHub 收藏过的项目" width="100%" />

<br />

<h3>留星 · KeepStar</h3>

<p>
  <strong>每一颗星，都是你在 GitHub 收藏过的项目。</strong><br />
  摘一颗看看，左滑道别，右滑留存。
</p>

<p>
  <a href="https://keepstar.pages.dev/"><strong>✨ 立即体验 KeepStar</strong></a>
  &nbsp;·&nbsp;
  <strong>简体中文</strong>
  &nbsp;/&nbsp;
  <a href="./README.en.md">English</a>
</p>

<p>
  <a href="https://keepstar.pages.dev/"><img src="https://img.shields.io/badge/Live_Demo-keepstar.pages.dev-ffcf84?style=flat-square&labelColor=162244" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/React_19-162244?style=flat-square&logo=react&logoColor=ffdf8e" alt="React 19" />
  <img src="https://img.shields.io/badge/Three.js-162244?style=flat-square&logo=threedotjs&logoColor=ffdf8e" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vercel_AI_SDK-162244?style=flat-square&logo=vercel&logoColor=ffdf8e" alt="Vercel AI SDK" />
  <img src="https://img.shields.io/badge/Local--First-162244?style=flat-square&logo=googlechrome&logoColor=7de8b2" alt="Local-First" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-162244?style=flat-square&labelColor=162244&color=243566" alt="MIT License" /></a>
</p>

</div>

<br />

> 很多年前随手点亮的 Star，如今还静静躺在列表的角落里。
>
> **留星 (KeepStar)** 不是冷冰冰的「批量取关工具」——它把你收藏过的 GitHub 仓库铺成一片可以漫步的 3D 星空，陪你在一杯茶的时间里重温当时的自己，把仍在发光的珍藏下来，向完成使命的轻轻道别。

<br />

## 把你的 GitHub Star 铺成一片星空

登录之后，你在 GitHub 收藏过的每一个仓库都会化作夜空里的一颗星。**同一周里连续 Star 的项目会自动连成星座**——点开其中一颗，就能一眼看到那几天里你正在折腾什么、对什么着迷。

## 不只是看看，也能轻松整理

摘下一颗星看看它的近况，**左滑道别，右滑留存**：

- 左滑的项目只会先暂存进「告别清单」，随时可以反悔找回；只有当你看过清单、亲自确认同步之后，留星才会在 GitHub 上取消 Star。
- 早就忘了多年前收藏的仓库是做什么的？可选接入你自己的 AI（支持 DeepSeek、OpenAI、Claude、Gemini、OpenRouter 与自定义中转站），用两句话帮你回忆它当年的用途和如今的处境。
- 整理数据缓存在本地浏览器，AI 请求 100% 由浏览器直连你配置的服务商，API Key 绝不经过本站服务器。

## 读懂星空里的每一颗星

<p align="center">
  <img src="./docs/star-atlas.svg" alt="读懂星空里的每一颗星" width="100%" />
</p>

<br />

## 本地开发与部署

项目纯浏览器端运行，支持 **Cloudflare Pages** 与 **Vercel** 零成本部署：

<details>
<summary><strong>本地开发</strong></summary>

<br />

1. 复制 `.env.example` 为 `.env.local`，填入 GitHub OAuth App 的 `GITHUB_CLIENT_ID` 与 `GITHUB_CLIENT_SECRET`（Callback URL 设为 `http://localhost:5173/api/auth/callback`）。
   > 也可以不配置 OAuth，直接在登录页使用 GitHub Personal Access Token（需 `public_repo`、`read:user` 权限）或体验示例星空。
2. 安装依赖并启动开发服务器：

```bash
pnpm install
pnpm dev
```

</details>

<details>
<summary><strong>部署到 Cloudflare Pages</strong></summary>

<br />

1. 在 Cloudflare Pages 关联本仓库：
   - **Build command**：`pnpm build`
   - **Build output directory**：`dist`
2. 在项目的 **Settings → Environment variables** 添加：
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. 在 GitHub OAuth App 中将 **Authorization callback URL** 设置为 `https://你的域名/api/auth/callback`。

Cloudflare 会自动识别 `functions/api/` 目录下的边缘函数。

</details>

<details>
<summary><strong>部署到 Vercel</strong></summary>

<br />

1. 在 Vercel 导入本仓库（自动识别 Vite，Build Command `pnpm build`，Output Directory `dist`）。
2. 在 **Settings → Environment Variables** 添加：
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. 在 GitHub OAuth App 中将 **Authorization callback URL** 设置为 `https://你的域名/api/auth/callback`。

Vercel 会自动识别 `api/` 目录下的 Edge Functions 与 `vercel.json` 路由配置。

</details>

<details>
<summary><strong>贡献翻译</strong></summary>

<br />

本项目内置简体中文（`zh-CN`）与英文（`en`），欢迎社区提交其他语言 PR：

1. 复制 `src/i18n/locales/en.json` 为 `src/i18n/locales/<lang>.json`（例如 `ja.json`）并翻译其中的字符串。
2. 在 `src/i18n/index.tsx` 中导入并在 `LOCALES` 注册即可自动生效。

</details>

<br />

---

<div align="center">
  <sub>愿每一颗曾照亮过你的星，都被温柔安放。 ✨</sub>
</div>
