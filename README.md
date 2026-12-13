# 星留 (Xingliu Web)

像刷照片一样重温与整理你的 GitHub Star。纯浏览器端运行（IndexedDB 本地缓存 + 直连 GitHub API），支持 **Cloudflare Pages** 与 **Vercel** 一键零成本部署。

## 本地开发

1. 复制 `.env.example` 为 `.env.local` 并填入 GitHub OAuth App 的 `GITHUB_CLIENT_ID` 与 `GITHUB_CLIENT_SECRET`（Callback URL 设为 `http://localhost:5173/api/auth/callback`）。
2. 启动开发服务器：

```bash
pnpm install
pnpm dev
```

## 部署到 Cloudflare Pages

1. 在 Cloudflare Pages 关联本仓库：
   - **Build command**: `pnpm build`
   - **Build output directory**: `dist`
2. 在项目的 **Settings → Environment variables** 添加：
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. 在 GitHub OAuth App 中将 **Authorization callback URL** 设置为 `https://你的域名/api/auth/callback`。

Cloudflare 会自动识别 `functions/api/` 目录下的边缘函数。

## 部署到 Vercel

1. 在 Vercel 导入本仓库（自动识别 Vite，Build Command `pnpm build`，Output Directory `dist`）。
2. 在 **Settings → Environment Variables** 添加：
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
3. 在 GitHub OAuth App 中将 **Authorization callback URL** 设置为 `https://你的域名/api/auth/callback`。

Vercel 会自动识别 `api/` 目录下的 Edge Functions 与 `vercel.json` 路由配置。
