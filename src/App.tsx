import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CircleHelp, Languages, ListChecks, Moon, RefreshCw, Search, Settings, Sparkles, Sun } from "lucide-react";
import { useSound } from "./components/Ambience";
import { Brand, GithubIcon } from "./components/Brand";
import { sampleRepos } from "./components/Demo";
import { Dialog } from "./components/Dialog";
import { Guide } from "./components/Landing";
import { Review } from "./components/Review";
import { useI18n } from "./i18n";
import { generateMemorySummary } from "./lib/ai";
import { storage } from "./lib/db";
import { toFarewellItem } from "./lib/deck";
import { fetchAllStarsAndFootprints, fetchReadmeExcerpt, fetchRepoCover, fetchViewerLogin, unstarReposBatch } from "./lib/github";
import { formatModShortcut, isMac, isTypingTarget } from "./lib/shortcuts";
import type { ConstellationMode, RepoRecord } from "./types";

const SettingsModal = lazy(() => import("./components/SettingsModal").then(m => ({ default: m.SettingsModal })));
const FarewellDrawer = lazy(() => import("./components/FarewellDrawer").then(m => ({ default: m.FarewellDrawer })));
const AuthView = lazy(() => import("./components/AuthView").then(m => ({ default: m.AuthView })));

type Panel = "auth" | "guide" | "settings" | "drawer" | null;
const EMPTY_REPOS: RepoRecord[] = [];

export default function App() {
  const { locale, cycleLocale, t } = useI18n();
  const { play, soundButton } = useSound();
  const [theme, setTheme] = useState(() => localStorage.getItem("keepstar_theme") === "light" ? "light" : "dark");
  const [token, setToken] = useState(storage.getToken);
  const [login, setLogin] = useState(storage.getLogin);
  const [onboarded, setOnboarded] = useState(storage.isOnboarded);
  const [aiConfig, setAiConfig] = useState(() => storage.isAiConfigured() ? storage.getAiConfig() : null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [demo, setDemo] = useState(false);
  const [demoPickSignal, setDemoPickSignal] = useState(0);
  const [demoChoices, setDemoChoices] = useState<Record<string, RepoRecord["decision"]>>({});
  const samples = useMemo(() => sampleRepos(locale).map(r => ({
    ...r, decision: demoChoices[r.nameWithOwner] ?? null,
  })), [locale, demoChoices]);
  const [repos, setRepos] = useState<RepoRecord[] | null>(null);
  const [session, setSession] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncCount, setSyncCount] = useState(0);
  const [syncStage, setSyncStage] = useState(0);
  const [syncFailed, setSyncFailed] = useState(false);
  const [syncExiting, setSyncExiting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [toast, setToast] = useState<string>();
  const [loadingIds, setLoadingIds] = useState(new Set<string>());
  const [streamingSummaries, setStreamingSummaries] = useState<Record<string, string>>({});
  const [autoAdvance, setAutoAdvance] = useState(storage.getAutoAdvance);
  const [dustBrightness, setDustBrightness] = useState(storage.getDustBrightness);
  const [constellationMode, setConstellationMode] = useState<ConstellationMode>(storage.getConstellationMode);
  const [dustMenuOpen, setDustMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const loadingIdsRef = useRef(loadingIds);
  loadingIdsRef.current = loadingIds;
  const dustMenuRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number>(0);
  const ready = !!token && onboarded;
  const farewellList = useMemo(() => (repos ?? []).filter(r => r.decision === "farewell")
    .map(r => toFarewellItem(r, locale)), [repos, locale]);

  function showToast(msg: string) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(undefined), 3000);
  }

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("keepstar_theme", theme);
  }, [theme]);

  useEffect(() => {
    storage.setDustBrightness(dustBrightness);
  }, [dustBrightness]);

  useEffect(() => {
    storage.setConstellationMode(constellationMode);
  }, [constellationMode]);

  useEffect(() => {
    if (!dustMenuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!dustMenuRef.current?.contains(e.target as Node)) setDustMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setDustMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [dustMenuOpen]);

  function authorize(tk: string, user?: string) {
    storage.setToken(tk);
    setToken(tk);
    if (user) {
      storage.setLogin(user);
      setLogin(user);
    }
    setAuthError(null);
    setPanel(null);
    setDemo(false);
    setDemoChoices({});
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const err = params.get("auth_error");
    const tk = params.get("token");
    if (!err && !tk) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (err) {
      setAuthError(err);
      setPanel("auth");
    } else if (tk) {
      authorize(tk);
      fetchViewerLogin(tk).then(user => {
        if (storage.getToken() !== tk) return;
        storage.setLogin(user);
        setLogin(user);
      }).catch(() => {});
    }
  }, []);

  async function reload() {
    const all = await storage.listRepos();
    setRepos(all.filter(r => r.decision !== "unstarred"));
    setSession(n => n + 1);
  }

  const showSyncLayer = Boolean(token && onboarded && !repos);
  const prevShowSync = useRef(showSyncLayer);
  const lastSyncCount = useRef(0);
  if (syncCount > 0) lastSyncCount.current = syncCount;

  useEffect(() => {
    if (prevShowSync.current && !showSyncLayer && !syncFailed) {
      setSyncExiting(true);
      const timer = window.setTimeout(() => setSyncExiting(false), 440);
      prevShowSync.current = showSyncLayer;
      return () => clearTimeout(timer);
    }
    prevShowSync.current = showSyncLayer;
  }, [showSyncLayer, syncFailed]);

  useEffect(() => {
    if (!syncing || repos) {
      setSyncStage(0);
      return;
    }
    const timer = window.setInterval(() => setSyncStage(n => (n + 1) % 4), 3200);
    return () => clearInterval(timer);
  }, [syncing, repos]);

  async function sync(activeToken: string) {
    setSyncing(true);
    setSyncFailed(false);
    setSyncExiting(false);
    lastSyncCount.current = 0;
    try {
      const { login: user, repos: incoming } = await fetchAllStarsAndFootprints(activeToken, page => {
        if (repos || storage.getToken() !== activeToken) return;
        setSyncCount(page.length);
      });
      if (storage.getToken() !== activeToken) return;
      storage.setLogin(user);
      setLogin(user);
      await storage.syncRepos(incoming);
      await reload();
      play("sync");
      showToast(t("toast.synced", { total: incoming.length, archived: incoming.filter(r => r.isArchived).length }));
    } catch (error) {
      setSyncFailed(true);
      showToast(t("toast.syncFailed", { error: String(error) }));
    } finally {
      setSyncing(false);
      setSyncCount(0);
    }
  }

  useEffect(() => {
    if (!token || !onboarded) return;
    let cancelled = false;
    storage.listRepos().then(all => {
      if (cancelled) return;
      const visible = all.filter(r => r.decision !== "unstarred");
      if (visible.length) setRepos(visible);
      else void sync(token);
    }).catch(() => {
      if (!cancelled) setSyncFailed(true);
    });
    return () => { cancelled = true; };
  }, [token, onboarded]);

  function patch(id: string, data: Partial<RepoRecord>) {
    setRepos(prev => prev?.map(r => r.nameWithOwner === id ? { ...r, ...data } : r) ?? null);
  }

  const onRead = useCallback(async (repo: RepoRecord) => {
    const id = repo.nameWithOwner;
    if (!token) return;
    // Older cached stars may not have a preview URL yet.
    if (repo.ogImageUrl === undefined) {
      fetchRepoCover(token, repo).then(async ogImageUrl => {
        if (storage.getToken() !== token) return;
        await storage.saveCover(id, ogImageUrl);
        patch(id, { ogImageUrl });
      }).catch(() => {}); // The card has a public GitHub preview fallback.
    }
    if (!aiConfig || repo.aiSummary || loadingIdsRef.current.has(id)) return;
    setLoadingIds(prev => new Set(prev).add(id));
    try {
      const readme = await fetchReadmeExcerpt(token, repo.owner, repo.name);
      const summary = await generateMemorySummary(aiConfig, repo, readme, locale, {
        onDelta: (partial) => {
          if (storage.getToken() !== token) return;
          setStreamingSummaries(prev => (prev[id] === partial ? prev : { ...prev, [id]: partial }));
        },
      });
      if (storage.getToken() !== token) return;
      await storage.saveAiSummary(id, summary);
      patch(id, { aiSummary: summary });
    } catch {
      // Keep the repository description available when the provider is offline.
    } finally {
      setStreamingSummaries(prev => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setLoadingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, [token, aiConfig, locale]);

  async function decide(id: string, decision: RepoRecord["decision"]) {
    if (!token) {
      setDemoChoices(prev => ({ ...prev, [id]: decision }));
      return true;
    }
    try {
      await storage.setDecision(id, decision);
      patch(id, { decision });
      return true;
    } catch {
      showToast(t("sky.saveError"));
      return false;
    }
  }

  async function commitFarewell() {
    if (!token || committing || !farewellList.length) return;
    setCommitting(true);
    try {
      const result = await unstarReposBatch(token, farewellList.map(f => f.id));
      const removed = new Set(result.succeeded);
      for (const id of removed) await storage.setDecision(id, "unstarred");
      setRepos(prev => prev?.map(r => removed.has(r.nameWithOwner) ? { ...r, decision: "unstarred" } : r) ?? null);
      if (result.failed.length === 0) setPanel(null);
      showToast(result.failed.length === 0
        ? t("toast.unstarSuccess", { count: removed.size })
        : t("toast.unstarPartial", { ok: removed.size, fail: result.failed.length }));
    } finally {
      setCommitting(false);
    }
  }

  async function restart(includeFarewell = false) {
    if (!token) {
      setDemoChoices({});
      setDemo(true);
      setDemoPickSignal(n => n + 1);
      return;
    }
    await storage.resetDecisions(includeFarewell);
    setPanel(null);
    await reload();
    showToast(t(includeFarewell ? "toast.progressReset" : "toast.cycleRestarted"));
  }

  const closePanel = () => { if (!committing) setPanel(null); };
  const enterDemo = () => { setDemo(true); closePanel(); };
  const startDemoPick = () => { setDemo(true); closePanel(); setDemoPickSignal(n => n + 1); };
  const exitDemo = () => { setDemo(false); };
  const onLogin = () => setPanel("auth");
  const onDrawer = () => setPanel("drawer");
  const onSettings = () => setPanel("settings");
  const refreshAi = () => setAiConfig(storage.isAiConfigured() ? storage.getAiConfig() : null);
  const displayed = token ? repos : samples;
  const canSearch = Boolean(displayed && displayed.length > 0 && !syncing && !committing);

  useEffect(() => {
    if (!canSearch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (mod && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPanel(null);
        setDustMenuOpen(false);
        setSearchOpen(v => !v);
        return;
      }
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !searchOpen &&
        !document.querySelector("dialog[open]") &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        setDustMenuOpen(false);
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canSearch, searchOpen]);

  return (
    <main className="universe">
      <header className="topbar">
        {demo ? (
          <div className="topbar-left">
            <button className="return" onClick={exitDemo}><ArrowLeft size={18} />{t("landing.home")}</button>
            <button type="button" className="demo-pill" onClick={onLogin} title={t("landing.demoBadgeTitle")}>
              <span className="demo-dot" aria-hidden="true" />
              <span>{t("landing.demoBadge")}</span>
            </button>
          </div>
        ) : <Brand />}
        <nav className="tools">
          {canSearch && (
            <button
              className="list-btn search-trigger"
              onClick={() => setSearchOpen(true)}
              aria-label={t("search.title")}
              title={`${t("search.title")} (${formatModShortcut("K")})`}
            >
              <Search size={16} />
              <span>{t("search.trigger")}</span>
              <kbd className="kbd">{formatModShortcut("K")}</kbd>
            </button>
          )}
          {ready && <>
            <button className="list-btn" onClick={onDrawer} disabled={syncing} aria-label={t("topbar.farewellList")}>
              <ListChecks size={18} /><span>{t("topbar.farewellList")}</span>{farewellList.length}
            </button>
            <button className="tool" disabled={syncing} onClick={() => sync(token)}
              aria-label={t("topbar.syncTitle")} title={t("topbar.syncTitle")}>
              <RefreshCw className={syncing ? "spinning" : ""} />
            </button>
            <button className="tool" onClick={onSettings} disabled={syncing}
              aria-label={t("topbar.settingsTitle")} title={t("topbar.settingsTitle")}><Settings /></button>
          </>}
          {!token && demo && (
            <button className="list-btn demo-login" onClick={onLogin} aria-label={t("landing.login")}>
              <GithubIcon size={18} /><span>{t("landing.login")}</span>
            </button>
          )}
          <button className="tool" onClick={() => setPanel("guide")} aria-label={t("landing.guide")} title={t("landing.guide")}><CircleHelp /></button>
          <button className="tool" onClick={cycleLocale} aria-label={t("topbar.langTitle")} title={t("topbar.langTitle")}><Languages /></button>
          <div className="dust-control" ref={dustMenuRef}>
            <button
              className={`tool${dustMenuOpen ? " active" : ""}`}
              onClick={() => setDustMenuOpen(v => !v)}
              aria-label={t("topbar.dustTitle")}
              aria-expanded={dustMenuOpen}
              title={t("topbar.dustTitle")}
            >
              <Sparkles />
            </button>
            {dustMenuOpen && (
              <div className="dust-popover" role="group" aria-label={t("topbar.dustTitle")}>
                <div className="dust-popover-section">
                  <div className="dust-popover-head">
                    <span>{t("topbar.dustLabel")}</span>
                    <span>{Math.round(dustBrightness * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.6}
                    step={0.05}
                    value={dustBrightness}
                    onChange={e => setDustBrightness(Number(e.target.value))}
                    aria-label={t("topbar.dustLabel")}
                  />
                </div>
                <div className="dust-popover-section">
                  <div className="dust-popover-head">
                    <span>{t("topbar.constellationLabel")}</span>
                  </div>
                  <div className="mode-segmented" role="radiogroup" aria-label={t("topbar.constellationLabel")}>
                    {(["focus", "always", "off"] as const).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={constellationMode === mode}
                        className={constellationMode === mode ? "active" : undefined}
                        onClick={() => setConstellationMode(mode)}
                      >
                        {t("topbar.constellation_" + mode)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="dust-popover-section">
                  <div className="dust-popover-head">
                    <span>{t("topbar.themeLabel")}</span>
                  </div>
                  <div className="mode-segmented two-cols" role="radiogroup" aria-label={t("topbar.themeLabel")}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={theme === "dark"}
                      className={theme === "dark" ? "active" : undefined}
                      onClick={() => setTheme("dark")}
                    >
                      <Moon size={13} />{t("topbar.themeDark")}
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={theme === "light"}
                      className={theme === "light" ? "active" : undefined}
                      onClick={() => setTheme("light")}
                    >
                      <Sun size={13} />{t("topbar.themeLight")}
                    </button>
                  </div>
                </div>
                <label className="auto-next">
                  {t("sky.auto")}
                  <input type="checkbox" checked={autoAdvance} onChange={e => {
                    setAutoAdvance(e.target.checked);
                    storage.setAutoAdvance(e.target.checked);
                  }} />
                </label>
              </div>
            )}
          </div>
          <a className="tool" href="https://github.com/fxaxg/keepstar" target="_blank" rel="noopener noreferrer"
            aria-label={t("landing.repo")} title={t("landing.repo")}><GithubIcon /></a>
          {soundButton}
        </nav>
      </header>
      <Review
        key={session}
        repos={displayed ?? EMPTY_REPOS}
        home={!token && !demo}
        guest={!token}
        login={login}
        play={play}
        busy={syncing || committing}
        onDemo={enterDemo}
        onExitDemo={exitDemo}
        demoPickSignal={demoPickSignal}
        onLogin={onLogin}
        onDrawer={onDrawer}
        onSettings={onSettings}
        onRead={onRead}
        loadingIds={loadingIds}
        streamingSummaries={streamingSummaries}
        dustBrightness={dustBrightness}
        constellationMode={constellationMode}
        autoAdvance={autoAdvance}
        aiConfigured={!!aiConfig}
        searchOpen={searchOpen}
        onCloseSearch={() => setSearchOpen(false)}
        overlay={displayed ? undefined : (
          !onboarded ? (
            <div className="onboarding">
              <Suspense fallback={null}>
                <AuthView step={2} login={login} onFinishOnboarding={() => {
                  refreshAi();
                  setOnboarded(true);
                }} />
              </Suspense>
            </div>
          ) : true
        )}
        onDecision={decide}
        onRestart={() => restart()}
      />
      {(showSyncLayer || syncExiting) && (
        <div
          className={`hero-copy reviewing${syncFailed ? "" : " syncing-stage"}${syncExiting ? " sync-exiting" : ""}`}
          role="status"
          aria-live="polite"
        >
          {!syncFailed && (
            <div className="sync-pill">
              <Sparkles size={14} className="sync-pill-icon" aria-hidden="true" />
              <span>
                {(syncCount || lastSyncCount.current) > 0
                  ? t("state.syncCount", { count: syncCount || lastSyncCount.current })
                  : t("state.syncingTitle")}
              </span>
            </div>
          )}
          <h1>{t(syncFailed ? "sky.syncError" : "state.syncingEyebrow")}</h1>
          <p key={syncFailed ? "err" : syncStage} className={syncFailed ? undefined : "sync-whisper"}>
            {syncFailed ? t("sky.retryHint") : t(`state.syncStage${syncStage + 1}`)}
          </p>
          {syncFailed && token && <button className="action warm" onClick={() => sync(token)}>{t("topbar.sync")}</button>}
        </div>
      )}
      {panel === "guide" && <Guide onClose={closePanel} />}
      <Suspense fallback={null}>
        {panel === "auth" && <Dialog kind="auth" label={t("auth.title")} onClose={closePanel}>
          <AuthView step={1} authError={authError} onDemo={startDemoPick} onPatAuthorized={authorize} />
        </Dialog>}
        {panel === "drawer" && <FarewellDrawer open items={farewellList} committing={committing}
          onClose={closePanel} onRestore={async id => {
            if (await decide(id, "keep")) {
              play("undo");
              showToast(t("toast.restored", { repo: id }));
            }
          }} onCommitAll={commitFarewell} />}
        {panel === "settings" && <SettingsModal open login={login} onClose={closePanel}
          onSaved={() => { refreshAi(); showToast(t("toast.aiSaved")); }}
          onResetProgress={() => restart(true)}
          onLogout={async () => {
            await storage.clearAll();
            setPanel(null);
            setToken(null);
            setLogin(null);
            setOnboarded(false);
            setRepos(null);
            setSession(n => n + 1);
            setToast(undefined);
          }} />}
      </Suspense>
      {toast && <div role="status" className="toast">{toast}</div>}
    </main>
  );
}
