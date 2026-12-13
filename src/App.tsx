import { useCallback, useEffect, useRef, useState } from "react";
import { AuthView } from "./components/AuthView";
import { FarewellDrawer } from "./components/FarewellDrawer";
import { MemoryCard } from "./components/MemoryCard";
import { SettingsModal } from "./components/SettingsModal";
import { LOCALES, useI18n } from "./i18n";
import { generateMemorySummary } from "./lib/ai";
import { storage } from "./lib/db";
import { pickNextRound, toCardView, toFarewellItem } from "./lib/deck";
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
  const { locale, cycleLocale, t } = useI18n();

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
    const list = all
      .filter((r) => r.decision === "farewell")
      .map((r) => toFarewellItem(r, locale));
    setFarewellList(list);
  }, [locale]);

  const loadRound = useCallback(
    async (isNextRound = false) => {
      const all = await storage.listRepos();
      const currentLogin = storage.getLogin() || "";
      const { cards: picked, remainingCount } = pickNextRound(
        all,
        currentLogin,
        locale,
        ROUND_SIZE
      );
      setCards(picked);
      setIndex(0);
      setRoundHistory([]);
      setExpanded(false);
      setRemainingAfterRound(Math.max(0, remainingCount - picked.length));
      if (isNextRound) setRoundNumber((r) => r + 1);
      await refreshFarewell();
    },
    [locale, refreshFarewell]
  );

  // Re-render current round cards seamlessly when language switches
  useEffect(() => {
    if (!token || !onboarded || cards.length === 0) return;
    (async () => {
      const all = await storage.listRepos();
      const map = new Map(all.map((r) => [r.nameWithOwner, r]));
      const currentLogin = storage.getLogin() || "";
      setCards((prev) =>
        prev.map((c, i) => {
          const raw = map.get(c.id);
          return raw ? toCardView(raw, all, currentLogin, i, locale) : c;
        })
      );
      await refreshFarewell();
    })();
  }, [locale]);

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
          showToast(t("toast.synced", { total: repos.length, archived }));
        }
      } catch (err) {
        if (!silent) showToast(t("toast.syncFailed", { error: String(err) }));
      } finally {
        setSyncing(false);
      }
    },
    [showToast, t]
  );

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const params = new URLSearchParams(hash.slice(1));
    const err = params.get("auth_error");
    const newToken = params.get("token");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    if (err) {
      setAuthError(t("auth.errOauth", { reason: err }));
      return;
    }

    if (newToken) {
      storage.setToken(newToken);
      setToken(newToken);
      fetchViewerLogin(newToken)
        .then((u) => {
          storage.setLogin(u);
          setLogin(u);
          syncStarsFromGithub(newToken, true);
        })
        .catch(() => {});
    }
  }, [syncStarsFromGithub, t]);

  useEffect(() => {
    if (!token || !onboarded) return;
    (async () => {
      const existing = await storage.listRepos();
      if (existing.length === 0) {
        await syncStarsFromGithub(token, false);
      }
      await loadRound(false);
    })();
  }, [token, onboarded]);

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
          const summary = await generateMemorySummary(cfg, repo, readme, locale);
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
  }, [aiConfigured, token, cards, index, aiLoadingIds, locale]);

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
    showToast(t("toast.undone", { repo: `${last.card.owner}/${last.card.name}` }));
  }, [roundHistory, refreshFarewell, showToast, t]);

  const handleRestoreFromDrawer = async (id: string) => {
    await storage.setDecision(id, "keep");
    setRoundHistory((prev) =>
      prev.map((h) => (h.card.id === id ? { ...h, decision: "keep" } : h))
    );
    await refreshFarewell();
    showToast(t("toast.restored", { repo: id }));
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
          ? t("toast.unstarSuccess", { count: res.succeeded.length })
          : t("toast.unstarPartial", { ok: res.succeeded.length, fail: res.failed.length })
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
    showToast(t("toast.cycleRestarted"));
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
            <span className="brand-name">{t("app.name")}</span>
            {isReady && cards.length > 0 && (
              <span className="brand-meta">
                <span className="round-tag">{t("app.roundLabel", { round: roundNumber })}</span>
                <span>{isRoundDone ? t("app.roundDone") : `${index + 1} / ${cards.length}`}</span>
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
                  <span>{t("topbar.farewellList")}</span>
                  <span className="pill-count">{farewellList.length}</span>
                </button>
                <button
                  className="pill-btn"
                  disabled={syncing}
                  onClick={handleManualSync}
                  title={t("topbar.syncTitle")}
                >
                  {syncing ? t("topbar.syncing") : t("topbar.sync")}
                </button>
                <button
                  className="pill-btn icon-only"
                  onClick={() => setSettingsOpen(true)}
                  title={t("topbar.settingsTitle")}
                  aria-label="Settings"
                >
                  ✦
                </button>
              </>
            )}
            <button
              className="pill-btn icon-only"
              onClick={cycleLocale}
              title={t("topbar.langTitle")}
              aria-label="Switch Language"
              style={{ fontSize: 11.5, fontFamily: "var(--font-mono)" }}
            >
              {LOCALES[locale].short}
            </button>
            <button
              className="pill-btn icon-only"
              onClick={() => setTheme((th) => (th === "light" ? "dark" : "light"))}
              title={t("topbar.themeTitle")}
              aria-label="Toggle Theme"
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
              onPatAuthorized={(tk, u) => {
                storage.setToken(tk);
                storage.setLogin(u);
                setToken(tk);
                setLogin(u);
                syncStarsFromGithub(tk, true);
              }}
              onFinishOnboarding={() => {
                setAiConfigured(storage.isAiConfigured());
                setOnboarded(true);
              }}
            />
          ) : syncing && cards.length === 0 ? (
            <div className="center-card" style={{ textAlign: "center" }}>
              <div className="center-eyebrow">{t("state.syncingEyebrow")}</div>
              <h2 className="center-title">{t("state.syncingTitle")}</h2>
              <p className="center-sub">{t("state.syncingSub")}</p>
            </div>
          ) : isAllExhausted ? (
            <div className="center-card">
              <div>
                <div className="center-eyebrow">{t("state.exhaustedEyebrow")}</div>
                <h1 className="center-title">{t("state.exhaustedTitle")}</h1>
                <p className="center-sub">{t("state.exhaustedSub")}</p>
              </div>
              <div className="btn-row">
                <button className="btn-ghost" onClick={() => setDrawerOpen(true)}>
                  {t("state.farewellBtnCount", { count: farewellList.length })}
                </button>
                <button className="btn-primary" onClick={handleResetKeep}>
                  {t("state.resetKeepBtn")}
                </button>
              </div>
            </div>
          ) : isRoundDone ? (
            <section className="center-card">
              <div>
                <div className="center-eyebrow">
                  {t("state.roundEyebrow", { round: roundNumber })}
                </div>
                <h1 className="center-title">
                  {leaveCount === 0
                    ? t("state.roundTitleAllKeep")
                    : t("state.roundTitleMixed", { count: leaveCount })}
                </h1>
                <p className="center-sub">
                  {t("state.roundSub", { count: farewellList.length })}
                </p>
              </div>

              <div className="summary-stats">
                <div className="stat-box">
                  <span className="stat-num">{cards.length}</span>
                  <span className="stat-label">{t("state.statReviewed")}</span>
                </div>
                <div className="stat-box">
                  <span className="stat-num keep-c">{keepCount}</span>
                  <span className="stat-label">{t("state.statKept")}</span>
                </div>
                <div className="stat-box">
                  <span className="stat-num leave-c">{leaveCount}</span>
                  <span className="stat-label">{t("state.statLeft")}</span>
                </div>
              </div>

              <div className="summary-memory-line">
                {t("state.remainingLine", { count: remainingAfterRound })}
              </div>

              <div className="btn-row">
                <button className="btn-ghost" onClick={() => setDrawerOpen(true)}>
                  {t("state.farewellBtnCount", { count: farewellList.length })}
                </button>
                <button
                  className="btn-primary"
                  onClick={() => (remainingAfterRound > 0 ? loadRound(true) : handleResetKeep())}
                >
                  {remainingAfterRound > 0
                    ? t("state.nextRoundBtn", {
                        count: Math.min(ROUND_SIZE, remainingAfterRound),
                      })
                    : t("state.restartBtn")}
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
                  title={t("dock.undoTitle")}
                >
                  ↺
                </button>
                <button
                  className="act-btn act-leave"
                  disabled={isRoundDone}
                  onClick={() => handleDecide("farewell")}
                >
                  ✕ {t("dock.leave")}
                </button>
                <button
                  className="act-btn act-keep"
                  disabled={isRoundDone}
                  onClick={() => handleDecide("keep")}
                >
                  ★ {t("dock.keep")}
                </button>
              </div>
              <div className="shortcuts-hint">
                <span>
                  <kbd className="kbd">←</kbd>
                  {t("dock.hintLeave")}
                </span>
                <span>
                  <kbd className="kbd">Space</kbd>
                  {t("dock.hintExpand")}
                </span>
                <span>
                  <kbd className="kbd">→</kbd>
                  {t("dock.hintKeep")}
                </span>
                <span>
                  <kbd className="kbd">Z</kbd>
                  {t("dock.hintUndo")}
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
          showToast(t("toast.aiSaved"));
        }}
        onResetProgress={async () => {
          await storage.resetDecisions(true);
          setSettingsOpen(false);
          setRoundNumber(1);
          await loadRound(false);
          showToast(t("toast.progressReset"));
        }}
        onLogout={async () => {
          await storage.clearAll();
          setSettingsOpen(false);
          setToken(null);
          setLogin(null);
          setOnboarded(false);
          setCards([]);
          setFarewellList([]);
          showToast(t("toast.loggedOut"));
        }}
      />

      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
