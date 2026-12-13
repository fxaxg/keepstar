import type { LocaleCode } from "../i18n";
import type { CardView, DecisionSignal, FarewellItem, RepoRecord } from "../types";

const GRADIENTS: Array<[string, string]> = [
  ["linear-gradient(135deg, #1b365d 0%, #275888 55%, #162238 100%)", "#3b82f6"],
  ["linear-gradient(135deg, #3b1f47 0%, #7c3866 55%, #24142d 100%)", "#c05689"],
  ["linear-gradient(135deg, #3a352c 0%, #5c5346 55%, #23201b 100%)", "#b59b6d"],
  ["linear-gradient(135deg, #102a43 0%, #1d4e89 55%, #0c1929 100%)", "#2f80ed"],
  ["linear-gradient(135deg, #4f251b 0%, #9b442d 55%, #2b1510 100%)", "#d96b43"],
  ["linear-gradient(135deg, #163832 0%, #235347 55%, #0b2b26 100%)", "#2a9d8f"],
];

const WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDate(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diffDays(later: Date, earlier: Date): number {
  return Math.max(0, Math.floor((later.getTime() - earlier.getTime()) / 86400000));
}

function fmtDuration(days: number, locale: LocaleCode): string {
  const isZh = locale === "zh-CN";
  if (days < 1) return isZh ? "不到 1 天" : "< 1 day";
  if (days < 30) return isZh ? `${days} 天` : `${days}d`;
  if (days < 365) {
    const m = Math.floor(days / 30);
    const d = days % 30;
    if (isZh) return d > 0 ? `${m} 个月 ${d} 天` : `${m} 个月`;
    return d > 0 ? `${m}mo ${d}d` : `${m}mo`;
  }
  const y = Math.floor(days / 365);
  const d = days % 365;
  if (isZh) return d > 0 ? `${y} 年 ${d} 天` : `${y} 年`;
  return d > 0 ? `${y}y ${d}d` : `${y}y`;
}

function fmtAgo(dt: Date | null, now: Date, locale: LocaleCode): string {
  const isZh = locale === "zh-CN";
  if (!dt) return isZh ? "未知" : "Unknown";
  const days = diffDays(now, dt);
  if (days === 0) return isZh ? "今天" : "today";
  if (days === 1) return isZh ? "昨天" : "yesterday";
  if (days < 30) return isZh ? `${days} 天前` : `${days}d ago`;
  if (days < 365) {
    const m = Math.floor(days / 30);
    return isZh ? `${m} 个月前` : `${m}mo ago`;
  }
  const y = Math.floor(days / 365);
  const m = Math.floor((days % 365) / 30);
  if (isZh) return m > 0 ? `${y} 年 ${m} 个月前` : `${y} 年前`;
  return m > 0 ? `${y}y ${m}mo ago` : `${y}y ago`;
}

function fmtStars(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

function periodText(h: number, locale: LocaleCode): string {
  if (locale === "zh-CN") {
    if (h < 5 || h >= 23) return "深夜";
    if (h < 8) return "清晨";
    if (h < 12) return "上午";
    if (h < 14) return "中午";
    if (h < 18) return "下午";
    return "晚上";
  }
  if (h < 5 || h >= 23) return "late night";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function computePrimarySignal(
  repo: RepoRecord,
  viewerLogin: string,
  now: Date,
  locale: LocaleCode
): DecisionSignal | null {
  const isZh = locale === "zh-CN";
  const isOwn =
    Boolean(viewerLogin) && repo.owner.toLowerCase() === viewerLogin.toLowerCase();
  const starredDt = parseDate(repo.starredAt);
  const createdDt = parseDate(repo.createdAt);
  const pushedDt = parseDate(repo.pushedAt);
  const archivedDt = parseDate(repo.archivedAt);
  const relDt = parseDate(repo.latestReleaseAt);

  const daysSincePush = pushedDt ? diffDays(now, pushedDt) : 9999;
  const daysAfterCreate =
    starredDt && createdDt ? diffDays(starredDt, createdDt) : 9999;

  if (repo.isArchived) {
    const arcStr = archivedDt
      ? isZh
        ? `${archivedDt.getFullYear()}年${archivedDt.getMonth() + 1}月`
        : `${MONTHS_EN[archivedDt.getMonth()]} ${archivedDt.getFullYear()}`
      : isZh
        ? "此前"
        : "previously";
    return {
      kind: "danger",
      title: isZh ? "项目已归档停止维护" : "Archived & unmaintained",
      detail: isZh
        ? `作者已于 ${arcStr} 归档此仓库，通常可以放心告别`
        : `Archived by owner in ${arcStr} — usually safe to say farewell`,
    };
  }

  if (isOwn) {
    return {
      kind: "gold",
      title: isZh ? "你亲手创造的项目" : "Your own repository",
      detail: isZh
        ? `已收获 ${fmtStars(repo.stargazerCount)} 颗星，合入过 ${repo.prs.length} 个 PR`
        : `${fmtStars(repo.stargazerCount)} stars earned, ${repo.prs.length} PR(s) merged`,
    };
  }

  if (repo.prs.length > 0) {
    const merged = repo.prs.filter((p) => p.state === "MERGED").length;
    if (isZh) {
      const action = merged > 0 ? `合入过 ${merged} 个 PR` : `提交过 ${repo.prs.length} 个 PR`;
      return {
        kind: "gold",
        title: "你是这个项目的贡献者",
        detail: `你曾在这里${action}（含：${truncate(repo.prs[0].title, 36)}）`,
      };
    }
    const action = merged > 0 ? `${merged} merged PR(s)` : `${repo.prs.length} PR(s)`;
    return {
      kind: "gold",
      title: "You contributed to this repo",
      detail: `${action} — e.g. ${truncate(repo.prs[0].title, 40)}`,
    };
  }

  if (repo.issues.length > 0) {
    return {
      kind: "gold",
      title: isZh
        ? `你曾参与过讨论（${repo.issues.length} 个 Issue）`
        : `You opened ${repo.issues.length} issue(s) here`,
      detail: isZh
        ? `曾提交：${truncate(repo.issues[0].title, 40)}`
        : `e.g. ${truncate(repo.issues[0].title, 44)}`,
    };
  }

  if (repo.fork) {
    const fc = parseDate(repo.fork.createdAt);
    const fp = parseDate(repo.fork.pushedAt);
    const modified = Boolean(fc && fp && fp.getTime() - fc.getTime() > 60000);
    const dateShort = repo.fork.createdAt.slice(0, 10);
    return {
      kind: modified ? "gold" : "neutral",
      title: isZh ? "你曾 Fork 过这个仓库" : "You forked this repository",
      detail: isZh
        ? modified
          ? `${dateShort} Fork 并在自己的副本里提交过修改`
          : `${dateShort} Fork 了一份副本，之后未再改动`
        : modified
          ? `Forked on ${dateShort} and pushed your own commits`
          : `Forked on ${dateShort} with no commits since`,
    };
  }

  if (daysAfterCreate <= 45 && repo.stargazerCount >= 500) {
    const d = Math.max(1, daysAfterCreate);
    return {
      kind: "gold",
      title: isZh ? `早期发现者 · 诞生第 ${d} 天` : `Early discoverer · Day ${d}`,
      detail: isZh
        ? `项目刚起步就被你点亮，如今已成长至 ${fmtStars(repo.stargazerCount)} Stars`
        : `You spotted it early — now at ${fmtStars(repo.stargazerCount)} stars`,
    };
  }

  if (daysSincePush >= 365) {
    const dur = fmtDuration(daysSincePush, locale);
    return {
      kind: "warn",
      title: isZh ? `已沉睡 ${dur}` : `Dormant for ${dur}`,
      detail: isZh
        ? `最后一次代码提交停留在 ${repo.pushedAt.slice(0, 10)}`
        : `Last code push was on ${repo.pushedAt.slice(0, 10)}`,
    };
  }

  if (daysSincePush <= 30) {
    const relPart =
      repo.latestReleaseTag && relDt
        ? ` · ${repo.latestReleaseTag} (${fmtAgo(relDt, now, locale)})`
        : "";
    return {
      kind: "alive",
      title: isZh
        ? `生命力旺盛 · ${fmtAgo(pushedDt, now, locale)}更新`
        : `Actively maintained · updated ${fmtAgo(pushedDt, now, locale)}`,
      detail: isZh
        ? `作者仍在持续维护迭代${relPart}`
        : `Still shipping updates${relPart}`,
    };
  }

  return null;
}

export function toCardView(
  repo: RepoRecord,
  allRepos: RepoRecord[],
  viewerLogin: string,
  colorIdx: number,
  locale: LocaleCode
): CardView {
  const isZh = locale === "zh-CN";
  const now = new Date();
  const starredDt = parseDate(repo.starredAt);
  const pushedDt = parseDate(repo.pushedAt);
  const relDt = parseDate(repo.latestReleaseAt);

  const daysStarred = starredDt ? diffDays(now, starredDt) : 0;
  const starredExact = starredDt
    ? `${starredDt.getFullYear()}-${pad2(starredDt.getMonth() + 1)}-${pad2(
        starredDt.getDate()
      )} ${pad2(starredDt.getHours())}:${pad2(starredDt.getMinutes())} · ${
        isZh
          ? `${WEEKDAYS_ZH[starredDt.getDay()]}${periodText(starredDt.getHours(), locale)}`
          : `${WEEKDAYS_EN[starredDt.getDay()]} ${periodText(starredDt.getHours(), locale)}`
      }`
    : repo.starredAt.slice(0, 10);

  const starredYearMonth = starredDt
    ? isZh
      ? `${starredDt.getFullYear()} 年 ${starredDt.getMonth() + 1} 月`
      : `${MONTHS_EN[starredDt.getMonth()]} ${starredDt.getFullYear()}`
    : isZh
      ? "多年前"
      : "years ago";

  const isOwn =
    Boolean(viewerLogin) && repo.owner.toLowerCase() === viewerLogin.toLowerCase();
  const isContributor = repo.prs.length > 0 || isOwn;

  const companions = starredDt
    ? allRepos
        .filter((o) => o.nameWithOwner !== repo.nameWithOwner)
        .filter((o) => {
          const odt = parseDate(o.starredAt);
          return odt ? Math.abs(odt.getTime() - starredDt.getTime()) <= 7 * 86400000 : false;
        })
        .map((o) => o.name)
    : [];

  const contextQuote =
    companions.length > 0
      ? isZh
        ? `${starredYearMonth}那一周，你还同时 Star 了 ${companions
            .slice(0, 3)
            .join("、")} 等 ${companions.length} 个项目。`
        : `That same week in ${starredYearMonth}, you also starred ${companions
            .slice(0, 3)
            .join(", ")} (${companions.length} total).`
      : isZh
        ? `你在 ${starredExact}，独自点亮了这颗星。`
        : `You starred this solo on ${starredExact}.`;

  const fpParts: string[] = [];
  if (isOwn) {
    fpParts.push(
      isZh
        ? `这是你亲手开源的作品，累计已收获 ${repo.stargazerCount} 颗星。`
        : `Your own open-source work with ${repo.stargazerCount} stars.`
    );
  }
  if (repo.prs.length > 0) {
    const titles = repo.prs
      .slice(0, 2)
      .map((p) => (isZh ? `「${truncate(p.title, 34)}」` : `"${truncate(p.title, 34)}"`))
      .join(isZh ? "、" : ", ");
    fpParts.push(isZh ? `你的 PR 足迹：${titles}。` : `Your PRs: ${titles}.`);
  }
  if (repo.issues.length > 0) {
    const titles = repo.issues
      .slice(0, 2)
      .map((i) => (isZh ? `「${truncate(i.title, 34)}」` : `"${truncate(i.title, 34)}"`))
      .join(isZh ? "、" : ", ");
    fpParts.push(isZh ? `你的 Issue 足迹：${titles}。` : `Your Issues: ${titles}.`);
  }
  if (repo.fork && repo.prs.length === 0) {
    fpParts.push(
      isZh
        ? `你在 ${repo.fork.createdAt.slice(0, 10)} Fork 过一份副本。`
        : `Forked on ${repo.fork.createdAt.slice(0, 10)}.`
    );
  }
  if (fpParts.length === 0) {
    fpParts.push(
      isZh
        ? "除点亮 Star 外，你暂未在此仓库留下 Issue 或 PR 足迹。"
        : "No issues or PRs on this repository beyond starring it."
    );
  }

  const hasAi = Boolean(repo.aiSummary && repo.aiSummary.trim());
  const summaryText = hasAi
    ? repo.aiSummary!.trim()
    : repo.description?.trim() ||
      (isZh
        ? "作者没有留下简介，可以展开查看仓库详情或配置 AI 生成记忆速览。"
        : "No description provided. Expand for details or configure AI to generate a recap.");

  const [gradient, fallbackAccent] = GRADIENTS[colorIdx % GRADIENTS.length];
  const lang = repo.language || "Repo";
  const langColor = repo.languageColor || "#8b949e";
  const accent = repo.languageColor || fallbackAccent;

  const commitMsg = repo.lastCommitMsg
    ? truncate(repo.lastCommitMsg, 40)
    : isZh
      ? "无提交摘要"
      : "No commit message";
  const lastCommit = `${fmtAgo(pushedDt, now, locale)} · ${commitMsg}`;
  const lastRelease = repo.latestReleaseTag
    ? relDt
      ? `${repo.latestReleaseTag} (${fmtAgo(relDt, now, locale)})`
      : repo.latestReleaseTag
    : isZh
      ? "暂无正式 Release"
      : "No formal release";

  return {
    id: repo.nameWithOwner,
    owner: repo.owner,
    name: repo.name,
    lang,
    langColor,
    stars: fmtStars(repo.stargazerCount),
    gradient,
    accent,
    ogImage: repo.usesCustomOg ? repo.ogImageUrl : null,
    isArchived: repo.isArchived,
    starredDuration: fmtDuration(daysStarred, locale),
    starredExact,
    starredYearMonth,
    isContributor,
    summaryText,
    isAiSummary: hasAi,
    signal: computePrimarySignal(repo, viewerLogin, now, locale),
    footprint: fpParts.join(" "),
    contextQuote,
    lastCommit,
    lastRelease,
    createdAt: repo.createdAt.slice(0, 10),
    license: repo.licenseSpdx || (isZh ? "未声明" : "Unspecified"),
    url: repo.url,
  };
}

export function toFarewellItem(repo: RepoRecord, locale: LocaleCode): FarewellItem {
  const dt = parseDate(repo.starredAt);
  const days = dt ? diffDays(new Date(), dt) : 0;
  return {
    id: repo.nameWithOwner,
    owner: repo.owner,
    name: repo.name,
    lang: repo.language || "Repo",
    starredDuration: fmtDuration(days, locale),
    url: repo.url,
  };
}

export function pickNextRound(
  allRepos: RepoRecord[],
  viewerLogin: string,
  locale: LocaleCode,
  count = 6
): { cards: CardView[]; remainingCount: number } {
  const now = new Date();
  const pending = allRepos.filter((r) => r.decision === null);
  const remainingCount = pending.length;
  if (pending.length === 0) return { cards: [], remainingCount: 0 };

  const cleanupLane: RepoRecord[] = [];
  const memoryLane: RepoRecord[] = [];

  for (const r of pending) {
    const pushedDt = parseDate(r.pushedAt);
    const daysSincePush = pushedDt ? diffDays(now, pushedDt) : 0;
    if (r.isArchived || daysSincePush >= 365) {
      cleanupLane.push(r);
    } else {
      memoryLane.push(r);
    }
  }

  cleanupLane.sort((a, b) => {
    if (a.isArchived !== b.isArchived) return a.isArchived ? -1 : 1;
    return a.pushedAt.localeCompare(b.pushedAt);
  });

  memoryLane.sort((a, b) => {
    const aBond = a.prs.length > 0 || a.issues.length > 0 || Boolean(a.fork) ? 1 : 0;
    const bBond = b.prs.length > 0 || b.issues.length > 0 || Boolean(b.fork) ? 1 : 0;
    if (aBond !== bBond) return bBond - aBond;
    return a.starredAt.localeCompare(b.starredAt);
  });

  const selected: RepoRecord[] = [];
  let ci = 0;
  let mi = 0;
  while (selected.length < count && (ci < cleanupLane.length || mi < memoryLane.length)) {
    if (ci < cleanupLane.length) selected.push(cleanupLane[ci++]);
    if (selected.length < count && mi < memoryLane.length) selected.push(memoryLane[mi++]);
  }

  return {
    cards: selected.map((r, i) => toCardView(r, allRepos, viewerLogin, i, locale)),
    remainingCount,
  };
}
