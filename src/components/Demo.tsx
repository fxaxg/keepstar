import type { LocaleCode } from "../i18n";
import type { RepoRecord } from "../types";

export function sampleRepos(locale: LocaleCode) {
  const zh = locale === "zh-CN";
  const samples = [
    {
      id: "vitejs/vite", stars: 72000, date: "2021-04-19", created: "2020-04-21",
      description: zh ? "给前端项目搭一个轻快的开发环境。保存代码的瞬间，浏览器里就能看到变化。" : "A fast development server for the web. Save a change and see it in your browser right away.",
    },
    {
      id: "vuejs/petite-vue", stars: 10300, date: "2022-06-03", created: "2021-07-01",
      description: zh ? "只在网页的一小块地方用上 Vue。一个计数器，一份小表单，几行代码就够了。" : "Add a little Vue to a static page. A few lines are enough for a counter or a small form.",
    },
    {
      id: "excalidraw/excalidraw", stars: 95000, date: "2021-04-21", created: "2020-01-01",
      description: zh ? "和朋友共用一块手绘风格的白板。那些还说不清楚的想法，可以先画下来。" : "A shared whiteboard for hand-drawn diagrams. Sketch out the ideas you don’t have words for yet.",
    },
    {
      id: "atom/atom", stars: 61000, date: "2017-10-02", created: "2011-08-08",
      description: zh ? "一款可以自由定制的文本编辑器。你还记得自己装的第一套主题吗？" : "A hackable text editor. Do you remember your first theme?",
    },
    {
      id: "sindresorhus/awesome", stars: 340000, date: "2017-10-05", created: "2014-07-11",
      description: zh ? "一份清单，收藏了许多其他清单。沿着一个链接，就能发现一整片新天地。" : "A collection of lists. Follow one link into a new corner of the web.",
    },
    {
      id: "facebookarchive/flux", stars: 17000, date: "2018-02-15", created: "2014-05-06",
      description: zh ? "从单向数据流出发，探索如何组织一个复杂的前端应用。" : "An approach to building applications with a unidirectional data flow.",
    },
  ];
  // Dates, counts and activity in the demo are illustrative.
  const examples = [
    ["vuejs/core", "构建渐进式用户界面的 JavaScript 框架。", "A progressive framework for building user interfaces."],
    ["facebook/react", "用组件组合网页和原生界面。", "Build web and native interfaces from components."],
    ["sveltejs/svelte", "把界面组件编译成精简的 JavaScript。", "Compile UI components to compact JavaScript."],
    ["withastro/astro", "为博客、文档和内容网站设计的框架。", "A web framework for content-rich sites."],
    ["vercel/next.js", "把路由和服务端渲染带到 React 应用中。", "Routing and server rendering for React applications."],
    ["nuxt/nuxt", "用 Vue 构建全栈网站。", "Build full-stack websites with Vue."],
    ["tailwindlabs/tailwindcss", "由小型工具类组成的 CSS 框架。", "A utility-first CSS framework."],
    ["unocss/unocss", "按需生成原子化 CSS。", "Generate atomic CSS on demand."],
    ["shadcn-ui/ui", "一组可以在项目里自由修改的 UI 组件。", "UI components you can adapt to your project."],
    ["lucide-icons/lucide", "细线条的开源矢量图标。", "A collection of open-source vector icons."],
    ["motiondivision/motion", "为界面添加自然的手势和动画。", "Gestures and animation for the web."],
    ["mrdoob/three.js", "在浏览器中搭建三维场景。", "Build 3D scenes in the browser."],
    ["pixijs/pixijs", "为交互图形和游戏提供二维渲染。", "A 2D renderer for interactive graphics."],
    ["pmndrs/react-three-fiber", "在 React 中组合三维场景。", "Compose Three.js scenes in React."],
    ["processing/p5.js", "用代码绘制图形，尝试生成艺术。", "A creative coding library for the web."],
    ["d3/d3", "将数据映射成可交互的图形。", "Map data to interactive graphics."],
    ["chartjs/Chart.js", "创建可交互的网页图表。", "Interactive charts for the web."],
    ["mermaid-js/mermaid", "用文本描述流程图与时序图。", "Turn text into flowcharts and sequence diagrams."],
    ["tldraw/tldraw", "给应用加一块无限延展的画布。", "An infinite canvas for your application."],
    ["penpot/penpot", "设计师和开发者共用的开源设计工具。", "An open-source design tool for teams."],
    ["microsoft/vscode", "一款可以安装扩展的代码编辑器。", "An extensible code editor."],
    ["neovim/neovim", "支持脚本和插件的终端编辑器。", "A scriptable terminal editor."],
    ["zed-industries/zed", "为协作编程设计的代码编辑器。", "A code editor built for collaboration."],
    ["helix-editor/helix", "使用多光标编辑文本的终端工具。", "A modal editor with multiple selections."],
    ["microsoft/TypeScript", "让 JavaScript 拥有静态类型检查。", "Static types for JavaScript."],
    ["nodejs/node", "在浏览器以外运行 JavaScript。", "Run JavaScript outside the browser."],
    ["denoland/deno", "原生支持 TypeScript 的运行时。", "A runtime with native TypeScript support."],
    ["oven-sh/bun", "集成打包器和测试工具的运行时。", "A runtime with bundling and testing tools."],
    ["pnpm/pnpm", "共享依赖存储的包管理器。", "A package manager with a shared store."],
    ["evanw/esbuild", "快速打包 JavaScript 和 TypeScript。", "A fast JavaScript and TypeScript bundler."],
    ["prettier/prettier", "让代码风格保持一致。", "Keep code formatting consistent."],
    ["biomejs/biome", "在一个工具里检查并格式化代码。", "Format and lint code with one tool."],
    ["vitest-dev/vitest", "使用 Vite 配置运行单元测试。", "Run unit tests with Vite."],
    ["microsoft/playwright", "在不同浏览器里自动测试网站。", "Test websites across browsers."],
    ["storybookjs/storybook", "独立开发和展示界面组件。", "Build and document components in isolation."],
    ["electron/electron", "用网页技术开发桌面应用。", "Build desktop apps with web technologies."],
    ["tauri-apps/tauri", "使用系统 WebView 的跨平台应用框架。", "Cross-platform apps with native webviews."],
    ["supabase/supabase", "围绕 PostgreSQL 的后端工具集。", "Backend tools built around PostgreSQL."],
    ["prisma/prisma", "以类型安全的方式读写数据库。", "Type-safe database access."],
    ["rust-lang/rust", "兼顾性能和内存安全的语言。", "A language for fast, memory-safe software."],
    ["golang/go", "用于构建可靠软件的编程语言。", "A programming language for building reliable software."],
    ["redis/redis", "用内存中的数据结构存储数据。", "An in-memory data structure store."],
  ];
  examples.forEach(([id, cn, en], i) => {
    const date = new Date(Date.UTC(2020 + Math.floor(i / 12), Math.floor(i / 3) % 4 * 3, 3 + i % 3));
    samples.push({ id, date: date.toISOString().slice(0, 10), created: "2018-01-01",
      stars: 12000 + i * 925, description: zh ? cn : en });
  });
  const repos = samples.map(({ id, date, created, stars, description }, index): RepoRecord => {
    const [owner, name] = id.split("/");
    return {
      nameWithOwner: id, owner, name, description, url: "https://github.com/" + id,
      language: "TypeScript", languageColor: "#65acfa", stargazerCount: stars,
      starredAt: date + "T14:20:00Z", createdAt: created,
      pushedAt: index % 4 === 1 || index === 3 ? "2023-03-12" : new Date().toISOString(),
      isArchived: index === 3 || index === 5, archivedAt: null,
      licenseSpdx: "MIT", latestReleaseTag: null, latestReleaseAt: null, lastCommitMsg: null,
      fork: null, prs: [], issues: index ? [] : [{ title: "Hot reload on Windows", createdAt: date, state: "CLOSED" }],
      aiSummary: null, decision: null, decidedAt: null,
    };
  });
  return repos;
}
