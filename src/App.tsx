import { useCallback, useEffect, useRef, useState } from "react";
import { AuthView } from "./components/AuthView";
import { FarewellDrawer } from "./components/FarewellDrawer";
import { MemoryCard } from "./components/MemoryCard";
import { SettingsModal } from "./components/SettingsModal";
import { generateMemorySummary } from "./lib/ai";
import { storage } from "./lib/db";
import { pickNextRound, toFarewellItem } from "./lib/deck";
import {
  fetchAllStarsAndFootprints,
  fetchReadmeExcerpt,
  fetchViewerLogin,
  unstarReposBatch,
} from "./lib/github";
import type { CardView, FarewellItem } from "./types";

const ROUND_SIZE = 6;

interface HistoryEntry {
  card: CardView;
  decision: "keep" | "farewell";
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => storage.getToken());
  const [login, setLogin] = useState<string | null>(() => storage.getLogin());
  const [onboarded, setOnboarded] = useState<boolean>(() => storage.isOnboarded());
  const [aiConfigured, setAiConfigured] = useState<boolean>(() => storage.isAiConfigured());
  const [authError, setAuthError] = useState<string | null>(null);

  const [cards, setCards] = useState<CardView[]>([]);
  const [index, setIndex] = useState(0);
  const [roundNumber, setRoundNumber] = useState(1);
  const [remainingAfterRound, setRemainingAfterRound] = useState(0);
  const [roundHistory, setRoundHistory] = useState<HistoryEntry[]>([]);
  const [farewellList, setFarewellList] = useState<FarewellItem[]>([]);
  const [expanded, setExpanded] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toast, setToast] = useState<string | null>(null);
  const [aiLoadingIds, setAiLoadingIds] = useState<Record<string, boolean>>({});

  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const refreshFarewell = useCallback(async () => {
    const all = await storage.listRepos();
    const list = all.filter((r) => r.decision === "farewell").map(toFarewellItem);
    setFarewellList(list);
  }, []);

  const loadRound = useCallback(
    async (isNextRound = false) => {
      const all = await storage.listRepos();
      const currentLogin = storage.getLogin() || "";
      const { cards: picked, remainingCount } = pickNextRound(all, currentLogin, ROUND_SIZE);
      setCards(picked);
      setIndex(0);
      setRoundHistory([]);
      setExpanded(false);
      setRemainingAfterRound(Math.max(0, remainingCount - picked.length));
      if (isNextRound) setRoundNumber((r) => r + 1);
      await refreshFarewell();
    },
    [refreshFarewell]
  );

  const syncStarsFromGithub = useCallback(
    async (activeToken: string, silent = false) => {
      setSyncing(true);
      try {
        const { login: ghLogin, repos } = await fetchAllStarsAndFootprints(activeToken);
        if (ghLogin) {
          storage.setLogin(ghLogin);
          setLogin(ghLogin);
        }
        await storage.upsertRepos(repos);
        if (!silent) {
          const archived = repos.filter((r) => r.isArchived).length;
          showToast(`已同步 ${repos.length} 个 Star（${archived} 个已归档）`);
        }
      } catch (err) {
        if (!silent) showToast(`同步失败: ${String(err)}`);
      } finally {
        setSyncing(false);
      }
    },
    [showToast]
  );

  // Consume OAuth callback hash (#token=... or #auth_error=...)
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const params = new URLSearchParams(hash.slice(1));
    const err = params.get("auth_error");
    const newToken = params.get("token");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    if (err) {
      setAuthError(`GitHub 登录未完成（${err}），请重试。`);
      return;
    }

    if (newToken) {
      storage.setToken(newToken);
      setToken(newToken);
      fetchViewerLogin(newToken)
        .then((u) => {
          storage.setLogin(u);
          setLogin(u);
          // Silently prefetch stars while user completes Step 2
          syncStarsFromGithub(newToken, true);
        })
        .catch(() => {});
    }
  }, [syncStarsFromGithub]);

  // Initial load once authenticated & onboarded
  useEffect(() => {
    if (!token || !onboarded) return;
    (async () => {
      const existing = await storage.listRepos();
      if (existing.length === 0) {
        await syncStarsFromGithub(token, false);
      }
      await loadRound(false);
    })();
  }, [token, onboarded, loadRound, syncStarsFromGithub]);

  // Background AI summary prefetch for current + next 2 cards
  useEffect(() => {
    if (!aiConfigured || !token || cards.length === 0 || index >= cards.length) return;
    const targets = cards
      .slice(index, index + 3)
      .filter((c) => !c.isAiSummary && !aiLoadingIds[c.id]);
    if (targets.length === 0) return;

    const cfg = storage.getAiConfig();
    targets.forEach((target) => {
      setAiLoadingIds((prev) => ({ ...prev, [target.id]: true }));
      (async () => {
        try {
          const repo = await storage.getRepo(target.id);
          if (!repo) return;
          const readme = await fetchReadmeExcerpt(token, repo.owner, repo.name);
          const summary = await generateMemorySummary(cfg, repo, readme);
          await storage.saveAiSummary(target.id, summary);
          setCards((prev) =>
            prev.map((c) =>
              c.id === target.id ? { ...c, summaryText: summary, isAiSummary: true } : c
            )
          );
        } catch {
          // Silently fall back to original description
        } finally {
          setAiLoadingIds((prev) => {
            const next = { ...prev };
            delete next[target.id];
            return next;
          });
        }
      })();
    });
  }, [aiConfigured, token, cards, index, aiLoadingIds]);

  const isReady = Boolean(token && onboarded);
  const activeCard = isReady ? (cards[index] ?? null) : null;
  const isRoundDone = isReady && cards.length > 0 && index >= cards.length;
  const isAllExhausted = isReady && cards.length === 0 && !syncing;

  const handleDecide = useCallback(
    async (decision: "keep" | "farewell") => {
      if (!activeCard) return;
      const target = activeCard;
      setExpanded(false);
      setRoundHistory((prev) => [...prev, { card: target, decision }]);
      setIndex((i) => i + 1);
      await storage.setDecision(target.id, decision);
      if (decision === "farewell") await refreshFarewell();
    },
    [activeCard, refreshFarewell]
  );

  const handleUndo = useCallback(async () => {
    if (roundHistory.length === 0) return;
    const last = roundHistory[roundHistory.length - 1];
    setRoundHistory((prev) => prev.slice(0, -1));
    setIndex((i) => Math.max(0, i - 1));
    setExpanded(false);
    await storage.setDecision(last.card.id, null);
    await refreshFarewell();
    showToast(`已撤回 ${last.card.owner}/${last.card.name}`);
  }, [roundHistory, refreshFarewell, showToast]);

  const handleRestoreFromDrawer = async (id: string) => {
    await storage.setDecision(id, "keep");
    setRoundHistory((prev) =>
      prev.map((h) => (h.card.id === id ? { ...h, decision: "keep" } : h))
    );
    await refreshFarewell();
    showToast(`已保留 ${id}`);
  };

  const handleCommitFarewell = async () => {
    if (!token || farewellList.length === 0) return;
    setCommitting(true);
    try {
      const ids = farewellList.map((f) => f.id);
      const res = await unstarReposBatch(token, ids);
      for (const id of res.succeeded) {
        await storage.setDecision(id, "unstarred");
      }
      await refreshFarewell();
      showToast(
        res.failed.length === 0
          ? `已成功取消 ${res.succeeded.length} 个仓库的 Star`
          : `成功 ${res.succeeded.length} 个，失败 ${res.failed.length} 个`
      );
      if (res.failed.length === 0) setDrawerOpen(false);
    } finally {
      setCommitting(false);
    }
  };

  const handleManualSync = async () => {
    if (!token) return;
    await syncStarsFromGithub(token, false);
    await loadRound(false);
  };

  const handleResetKeep = async () => {
    await storage.resetDecisions(false);
    setRoundNumber(1);
    await loadRound(false);
    showToast("已开启新一轮星海重温");
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (drawerOpen || settingsOpen || !activeCard) return;
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        handleDecide("farewell");
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        handleDecide("keep");
      } else if (e.key === " " || e.key === "ArrowUp") {
        e.preventDefault();
        setExpanded((v) => !v);
      } else if (e.key === "z" || e.key === "Z") {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen, settingsOpen, activeCard, handleDecide, handleUndo]);

  const keepCount = roundHistory.filter((h) => h.decision === "keep").length;
  const leaveCount = roundHistory.filter((h) => h.decision === "farewell").length;
  const progressPct = cards.length > 0 ? Math.min(100, (index / cards.length) * 100) : 0;

  return (
    <>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progressPct}%` }} />
      </div>
      <div className="ambient">
        <div
          className="ambient-orb"
          style={{ "--accent": activeCard?.accent ?? "#178052" } as React.CSSProperties}
        />
      </div>

      <div className="app">
        <header className="topbar">
          <div className="brand">
            <div className="brand-mark">✦</div>
            <span className="brand-name">星留</span>
            {isReady && cards.length > 0 && (
              <span className="brand-meta">
                <span className="round-tag">第 {roundNumber} 轮</span>
                <span>{isRoundDone ? "已完成" : `${index + 1} / ${cards.length}`}</span>
              </span>
            )}
          </div>

          <div className="topbar-right">
            {isReady && (
              <>
                <button
                  className={`pill-btn ${farewellList.length > 0 ? "has-items" : ""}`}
                  onClick={() => setDrawerOpen(true)}
                >
                  <span>告别清单</span>
                  <span className="pill-count">{farewellList.length}</span>
                </button>
                <button
                  className="pill-btn"
                  disabled={syncing}
                  onClick={handleManualSync}
                  title="从 GitHub 重新拉取最新 Star"
                >
                  {syncing ? "同步中…" : "同步"}
                </button>
                <button
                  className="pill-btn icon-only"
                  onClick={() => setSettingsOpen(true)}
                  title="AI 与账号设置"
                  aria-label="设置"
                >
                  ✦
                </button>
              </>
            )}
            <button
              className="pill-btn icon-only"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              title="切换浅色 / 深色模式"
              aria-label="切换主题"
            >
              {theme === "light" ? "☾" : "☀"}
            </button>
          </div>
        </header>

        <main className="stage">
          {!isReady ? (
            <AuthView
              step={token ? 2 : 1}
              login={login}
              authError={authError}
              onPatAuthorized={(t, u) => {
                storage.setToken(t);
                storage.setLogin(u);
                setToken(t);
                setLogin(u);
                syncStarsFromGithub(t, true);
              }}
              onFinishOnboarding={() => {
                setAiConfigured(storage.isAiConfigured());
                setOnboarded(true);
              }}
            />
          ) : syncing && cards.length === 0 ? (
            <div className="center-card" style={{ textAlign: "center" }}>
              <div className="center-eyebrow">正在同步星海</div>
              <h2 className="center-title">拉取你的 Star 与贡献足迹…</h2>
              <p className="center-sub">数据直接从 GitHub 同步到本机浏览器缓存，稍候片刻。</p>
            </div>
          ) : isAllExhausted ? (
            <div className="center-card">
              <div>
                <div className="center-eyebrow">星海已巡礼完毕</div>
                <h1 className="center-title">所有待回溯的 Star 都已处理</h1>
                <p className="center-sub">
                  你可以去告别清单同步取消不需要的 Star，或者重置已留存记录重新开始重温。
                </p>
              </div>
              <div className="btn-row">
                <button className="btn-ghost" onClick={() => setDrawerOpen(true)}>
                  告别清单 ({farewellList.length})
                </button>
                <button className="btn-primary" onClick={handleResetKeep}>
                  重温已留存的星海
                </button>
              </div>
            </div>
          ) : isRoundDone ? (
            <section className="center-card">
              <div>
                <div className="center-eyebrow">第 {roundNumber} 轮回溯已完成</div>
                <h1 className="center-title">
                  {leaveCount === 0
                    ? "这一轮的每一颗星，你都舍不得放下"
                    : `告别了 ${leaveCount} 位旧友，留下的都是星光`}
                </h1>
                <p className="center-sub">
                  当前共有 {farewellList.length} 个项目暂存在告别清单中，确认后才会真正取消 Star。
                </p>
              </div>

              <div className="summary-stats">
                <div className="stat-box">
                  <span className="stat-num">{cards.length}</span>
                  <span className="stat-label">本轮重温</span>
                </div>
                <div className="stat-box">
                  <span className="stat-num keep-c">{keepCount}</span>
                  <span className="stat-label">选择留存</span>
                </div>
                <div className="stat-box">
                  <span className="stat-num leave-c">{leaveCount}</span>
                  <span className="stat-label">温柔道别</span>
                </div>
              </div>

              <div className="summary-memory-line">
                还有 <strong>{remainingAfterRound}</strong> 颗尘封的星等待回溯。
              </div>

              <div className="btn-row">
                <button className="btn-ghost" onClick={() => setDrawerOpen(true)}>
                  告别清单 ({farewellList.length})
                </button>
                <button
                  className="btn-primary"
                  onClick={() => (remainingAfterRound > 0 ? loadRound(true) : handleResetKeep())}
                >
                  {remainingAfterRound > 0
                    ? `开启下一轮 (${Math.min(ROUND_SIZE, remainingAfterRound)} 个)`
                    : "重新重温星海"}
                </button>
              </div>
            </section>
          ) : (
            <div className={`card-deck ${expanded ? "is-expanded" : ""}`}>
              {cards.slice(index, index + 3).map((c, offset) => (
                <MemoryCard
                  key={c.id}
                  card={c}
                  position={offset === 0 ? "active" : offset === 1 ? "next" : "third"}
                  expanded={offset === 0 && expanded}
                  aiConfigured={aiConfigured}
                  aiLoading={Boolean(aiLoadingIds[c.id])}
                  onToggleExpand={() => setExpanded((v) => !v)}
                  onDecide={handleDecide}
                  onOpenAiSettings={() => setSettingsOpen(true)}
                />
              ))}
            </div>
          )}
        </main>

        <footer className="dock-area">
          {isReady && cards.length > 0 && (
            <>
              <div className="dock" style={{ opacity: isRoundDone ? 0.42 : 1 }}>
                <button
                  className="act-btn act-undo"
                  disabled={roundHistory.length === 0}
                  onClick={handleUndo}
                  title="撤回上一步 (Z)"
                >
                  ↺
                </button>
                <button
                  className="act-btn act-leave"
                  disabled={isRoundDone}
                  onClick={() => handleDecide("farewell")}
                >
                  ✕ 道别
                </button>
                <button
                  className="act-btn act-keep"
                  disabled={isRoundDone}
                  onClick={() => handleDecide("keep")}
                >
                  ★ 留存
                </button>
              </div>
              <div className="shortcuts-hint">
                <span>
                  <kbd className="kbd">←</kbd>道别
                </span>
                <span>
                  <kbd className="kbd">Space</kbd>展开记忆
                </span>
                <span>
                  <kbd className="kbd">→</kbd>留存
                </span>
                <span>
                  <kbd className="kbd">Z</kbd>撤回
                </span>
              </div>
            </>
          )}
        </footer>
      </div>

      <FarewellDrawer
        open={drawerOpen}
        items={farewellList}
        committing={committing}
        onClose={() => setDrawerOpen(false)}
        onRestore={handleRestoreFromDrawer}
        onCommitAll={handleCommitFarewell}
      />

      <SettingsModal
        open={settingsOpen}
        login={login}
        onClose={() => setSettingsOpen(false)}
        onSaved={() => {
          setAiConfigured(storage.isAiConfigured());
          showToast("AI 配置已保存，正在为你生成记忆速览");
        }}
        onResetProgress={async () => {
          await storage.resetDecisions(true);
          setSettingsOpen(false);
          setRoundNumber(1);
          await loadRound(false);
          showToast("已重置全部留存与告别状态，可以重新开始测试");
        }}
        onLogout={async () => {
          await storage.clearAll();
          setSettingsOpen(false);
          setToken(null);
          setLogin(null);
          setOnboarded(false);
          setCards([]);
          setFarewellList([]);
          showToast("已退出登录");
        }}
      />

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
