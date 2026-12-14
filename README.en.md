<div align="center">

<img src="./docs/banner.png" alt="KeepStar — Every star is a project you saved on GitHub" width="100%" />

<br />

<h3>KeepStar · 留星</h3>

<p>
  <strong>Every star is a project you saved on GitHub.</strong><br />
  Pick one to revisit — swipe left to bid farewell, swipe right to keep.
</p>

<p>
  <a href="https://keepstar.pages.dev/"><strong>✨ Try KeepStar Live</strong></a>
  &nbsp;·&nbsp;
  <a href="./README.md">简体中文</a>
  &nbsp;/&nbsp;
  <strong>English</strong>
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

> Stars you clicked years ago are still resting quietly in the corners of your GitHub list.
>
> **KeepStar** isn’t a cold bulk-unstar utility — it weaves your starred repositories into a calm 3D night sky, inviting you to revisit who you were back then, treasure what still shines, and gently let go of what has served its time.

<br />

## Turn Your GitHub Stars into a Night Sky

Once signed in, every repository you’ve starred on GitHub becomes a star in the sky. **Repositories starred within the same week automatically connect into constellations** — pick one to see what else caught your eye during that chapter of your life.

## More Than Stargazing — Curate at Your Own Pace

Pick a star to check in on it — **swipe left to bid farewell, swipe right to keep**:

- Swiping left only stages a repo in your Farewell List so you can restore it anytime. Nothing is unstarred on GitHub until you review the list and confirm.
- Forgot what a repo from years ago actually does? Optionally connect your own AI provider (DeepSeek, OpenAI, Claude, Gemini, OpenRouter, or any OpenAI-compatible relay) for a crisp two-sentence memory recap.
- Everything runs locally in your browser (IndexedDB + localStorage), and AI requests go 100% directly from your browser to your provider — your API key never passes through KeepStar’s servers.

## Reading the Stars

<p align="center">
  <img src="./docs/star-atlas-en.svg" alt="Reading the stars" width="100%" />
</p>

<br />

## Local Development & Deployment

Runs entirely in the browser, with zero-cost deployment on **Cloudflare Pages** and **Vercel**:

<details>
<summary><strong>Local Development</strong></summary>

<br />

1. Copy `.env.example` to `.env.local` and fill in your GitHub OAuth App’s `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` (Callback URL: `http://localhost:5173/api/auth/callback`).
   > You can also skip OAuth locally and sign in with a GitHub Personal Access Token (`public_repo`, `read:user`) or explore the built-in Demo Sky.
2. Install dependencies and start the dev server:

```bash
pnpm install
pnpm dev
```

</details>

<details>
<summary><strong>Deploy to Cloudflare Pages</strong></summary>

<br />

1. Connect this repository in Cloudflare Pages:
   - **Build command**: `pnpm build`
   - **Build output directory**: `dist`
2. Add environment variables in **Settings → Environment variables**:
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. Set your GitHub OAuth App **Authorization callback URL** to `https://<your-domain>/api/auth/callback`.

Cloudflare automatically detects edge functions under `functions/api/`.

</details>

<details>
<summary><strong>Deploy to Vercel</strong></summary>

<br />

1. Import this repository in Vercel (Vite is auto-detected: Build Command `pnpm build`, Output Directory `dist`).
2. Add environment variables in **Settings → Environment Variables**:
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. Set your GitHub OAuth App **Authorization callback URL** to `https://<your-domain>/api/auth/callback`.

Vercel automatically uses Edge Functions in `api/` along with `vercel.json`.

</details>

<details>
<summary><strong>Contributing Translations</strong></summary>

<br />

KeepStar ships with Simplified Chinese (`zh-CN`) and English (`en`). Community translations are very welcome:

1. Copy `src/i18n/locales/en.json` to `src/i18n/locales/<lang>.json` (e.g. `ja.json`) and translate the strings.
2. Import and register the locale in `src/i18n/index.tsx` under `LOCALES`.

</details>

<br />

---

<div align="center">
  <sub>May every star that once lit your way find a gentle home. ✨</sub>
</div>
