import "./review.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Sparkles, Star, Undo2, X } from "lucide-react";
import { useI18n } from "../i18n";
import { reviewOrder, starStatus, toCardView } from "../lib/deck";
import { isTypingTarget } from "../lib/shortcuts";
import { groupWeeklyConstellations } from "../lib/sky";
import type { ConstellationMode, RepoRecord, SkyFilter } from "../types";
import type { Play } from "./Ambience";
import { GithubIcon } from "./Brand";
import { HeroStar } from "./HeroStar";
import { Landing } from "./Landing";
import { Sky } from "./Sky";
import { StarGlyph } from "./StarGlyph";

const CardDeck = lazy(() => import("./MemoryCard"));
const SearchModal = lazy(() => import("./SearchModal").then(m => ({ default: m.SearchModal })));

type Decision = "keep" | "farewell";

interface ReviewProps {
  repos: RepoRecord[];
  login: string | null;
  guest: boolean;
  home: boolean;
  play: Play;
  busy: boolean;
  onDemo: () => void;
  onExitDemo: () => void;
  demoPickSignal: number;
  onLogin: () => void;
  onRestart: () => void;
  onDrawer: () => void;
  onDecision: (id: string, decision: Decision | null) => Promise<boolean>;
  onRead: (repo: RepoRecord) => void;
  loadingIds: Set<string>;
  streamingSummaries: Record<string, string>;
  dustBrightness: number;
  constellationMode: ConstellationMode;
  autoAdvance: boolean;
  aiConfigured: boolean;
  searchOpen: boolean;
  onCloseSearch: () => void;
  onSettings: () => void;
  overlay?: ReactNode;
}

export function Review(props: ReviewProps) {
  const { repos, guest, home, login, play, onLogin, onDemo, onExitDemo, demoPickSignal, busy, overlay } = props;
  const { t, locale } = useI18n();
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => setReduced(media.matches);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, []);
  const [selectedId, setSelectedId] = useState<string>();
  const [skyFilter, setSkyFilter] = useState<SkyFilter>(null);
  const [hoveredCompanionId, setHoveredCompanionId] = useState<string>();
  const [history, setHistory] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [direction, setDirection] = useState(0);
  const [switchingStar, setSwitchingStar] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const writing = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(repos.map(r => [r.nameWithOwner, r])), [repos]);
  const orderStateRef = useRef<{ guest: boolean; ids: string[] }>({ guest, ids: [] });
  const order = useMemo(() => {
    if (guest) {
      const ids = repos.map(r => r.nameWithOwner);
      orderStateRef.current = { guest: true, ids };
      return ids;
    }
    const prev = orderStateRef.current.guest ? [] : orderStateRef.current.ids;
    const keptIds = prev.filter(id => byId.has(id));
    const seen = new Set(keptIds);
    const additions = repos.filter(r => r.decision === null && !seen.has(r.nameWithOwner));
    const nextIds = additions.length ? [...keptIds, ...reviewOrder(additions)] : keptIds;
    orderStateRef.current = { guest: false, ids: nextIds };
    return nextIds;
  }, [repos, guest, byId]);
  const clusterSiblings = useMemo(() => {
    const groups = groupWeeklyConstellations(repos.map(r => r.starredAt));
    const map = new Map<string, string[]>();
    for (const g of groups) {
      const ids = g.members.map(i => repos[i].nameWithOwner);
      for (const id of ids) map.set(id, ids);
    }
    return map;
  }, [repos]);
  const pending = useMemo(() => order.filter(id => byId.get(id)?.decision === null), [byId, order]);
  const loginLower = login?.toLowerCase() ?? "";
  const matchesFilter = useCallback(
    (repo: RepoRecord, filter: SkyFilter) => {
      if (!filter) return true;
      const isOwn = Boolean(loginLower) && repo.owner.toLowerCase() === loginLower;
      if (filter === "own") return isOwn;
      if (filter === "pr") return !isOwn && repo.prs.length > 0;
      return starStatus(repo) === filter;
    },
    [loginLower]
  );
  const activePool = useMemo(() => {
    if (!skyFilter) return pending;
    const filtered = pending.filter(id => {
      const r = byId.get(id);
      return r ? matchesFilter(r, skyFilter) : false;
    });
    return filtered.length ? filtered : pending;
  }, [pending, skyFilter, byId, matchesFilter]);
  const filterCounts = useMemo(() => {
    const counts: Record<Exclude<SkyFilter, null>, number> = {
      active: 0,
      quiet: 0,
      archived: 0,
      unknown: 0,
      own: 0,
      pr: 0,
    };
    const now = new Date();
    for (const r of repos) {
      if (r.decision === "unstarred" || r.decision === "farewell") continue;
      counts[starStatus(r, now)]++;
      const isOwn = Boolean(loginLower) && r.owner.toLowerCase() === loginLower;
      if (isOwn) counts.own++;
      else if (r.prs.length > 0) counts.pr++;
    }
    return counts;
  }, [repos, loginLower]);
  const toggleFilter = (next: Exclude<SkyFilter, null>) => {
    setSkyFilter(prev => (prev === next ? null : next));
  };
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const card = useMemo(() => selected && toCardView(selected, repos, login ?? "", locale),
    [selected, repos, login, locale]);
  const done = pending.length === 0;
  const kept = repos.filter(r => r.decision === "keep").length;
  const farewellCount = repos.filter(r => r.decision === "farewell").length;
  const last = history.filter(id => byId.get(id)?.decision !== "unstarred").at(-1);
  const count = repos.filter(r => r.decision !== "unstarred").length;
  const reviewed = count - pending.length;
  const [revealedId, setRevealedId] = useState<string>();
  const [deckReady, setDeckReady] = useState(false);
  const revealed = deckReady && (reduced || revealedId === selectedId);
  useEffect(() => {
    if (!selectedId || reduced) {
      setRevealedId(undefined);
      return;
    }
    // Leave the selected star visible during the approach. Paging or hopping is quicker.
    const delay = direction || switchingStar ? 240 : 480;
    const timer = window.setTimeout(() => setRevealedId(selectedId), delay);
    return () => clearTimeout(timer);
  }, [selectedId, direction, switchingStar, reduced]);

  useEffect(() => {
    if (selectedId) stage.current?.focus({ preventScroll: true });
  }, [selectedId]);

  const pick = useCallback((id: string) => {
    if (busy || writing.current) return;
    const target = byId.get(id);
    if (!target || target.decision === "farewell" || target.decision === "unstarred") return;
    if (home) onDemo();
    const isHop = Boolean(selectedId && selectedId !== id);
    setDirection(0);
    setSwitchingStar(isHop);
    setHoveredCompanionId(undefined);
    setExpanded(false);
    setSelectedId(id);
    play("pick", order.indexOf(id));
    props.onRead(target);
  }, [busy, byId, home, onDemo, selectedId, play, order, props.onRead]);

  const pickRandom = useCallback(() => {
    const pool = activePool.length ? activePool : order;
    if (!pool.length) return;
    pick(pool[Math.floor(Math.random() * pool.length)]);
  }, [activePool, order, pick]);
  const handlePet = useCallback(() => play("pet"), [play]);

  const lastPickSignal = useRef(demoPickSignal);
  useEffect(() => {
    if (demoPickSignal === lastPickSignal.current) return;
    lastPickSignal.current = demoPickSignal;
    pickRandom();
  }, [demoPickSignal, pickRandom]);

  useEffect(() => {
    if (!home) return;
    setDirection(0);
    setSwitchingStar(false);
    setHoveredCompanionId(undefined);
    setSelectedId(undefined);
    setExpanded(false);
  }, [home]);

  function close() {
    if (writing.current) return;
    if (selectedId) play("close");
    setDirection(0);
    setSwitchingStar(false);
    setHoveredCompanionId(undefined);
    setSelectedId(undefined);
    setExpanded(false);
    if (guest) onExitDemo();
  }

  function toggleExpand() {
    if (!expanded) play("expand");
    setExpanded(!expanded);
  }

  async function decide(choice: Decision) {
    if (busy || writing.current || !selected || !revealed) return;
    const id = selected.nameWithOwner;
    writing.current = true;
    try {
      if (!await props.onDecision(id, choice)) return;
      const siblings = clusterSiblings.get(id) ?? [];
      const nextInConstellation = siblings.find(other => {
        if (other === id) return false;
        const r = byId.get(other);
        return r?.decision === null && matchesFilter(r, skyFilter);
      });
      const next = props.autoAdvance
        ? nextInConstellation ?? activePool.find(other => other !== id)
        : undefined;
      setHistory(prev => [...prev, id]);
      setDirection(choice === "keep" ? 1 : -1);
      setExpanded(false);
      setSelectedId(next);
      if (next) props.onRead(byId.get(next)!);
      else if (guest && pending.length > 1) onExitDemo();
      play(pending.length === 1 ? "done" : choice);
    } finally {
      writing.current = false;
    }
  }

  async function undo() {
    if (busy || writing.current || !last) return;
    writing.current = true;
    try {
      if (!await props.onDecision(last, null)) return;
      setHistory(prev => prev.filter(h => h !== last));
      setDirection(0);
      setExpanded(false);
      setSelectedId(last);
      play("undo");
    } finally {
      writing.current = false;
    }
  }

  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (home || busy || e.repeat || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]") || isTypingTarget(e.target)) return;
      if (e.key.toLowerCase() === "z") { void undo(); return; }
      if (!selected) return;
      if (e.key === " " && (e.target as Element).closest("input,button,a")) return;
      switch (e.key.toLowerCase()) {
        case "escape": close(); break;
        case "arrowleft": case "a": void decide("farewell"); break;
        case "arrowright": case "d": void decide("keep"); break;
        case " ": case "arrowup": toggleExpand(); break;
        default: return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  const undoButton = <button className="tool undo" disabled={!last || busy} onClick={undo}
    title={t("dock.undoTitle")} aria-label={t("dock.undoTitle")}><Undo2 /></button>;
  const progress = count > 0 && (
    <div className="total-progress">
      {guest ? (
        <button type="button" className="demo-tag" onClick={onLogin} title={t("landing.demoBadgeTitle")}>
          {t("landing.demo")}
        </button>
      ) : (
        <span>{t("sky.progress")}</span>
      )}
      <progress max={count} value={reviewed} aria-label={t("sky.progress")} />
      <span>{reviewed} / {count}</span>
    </div>
  );

  const renderHighlightNumbers = (text: string, withUnderline = false) =>
    text.split(/(\d+)/).map((part, idx) =>
      /^\d+$/.test(part) ? (
        withUnderline ? (
          <em key={idx} className="review-num">
            {part}
            <svg viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true">
              <path d="M1 8C20 1 83 -3 118 5Q121 7 118 8C77 4 35 5 2 10Z" />
            </svg>
          </em>
        ) : (
          <strong key={idx} className="review-inline-num">{part}</strong>
        )
      ) : (
        part
      )
    );

  return (
    <>
      <Sky
        repos={repos}
        guest={guest}
        selected={overlay ? undefined : selected}
        advancing={!overlay && !!selected && (direction !== 0 || switchingStar)}
        login={login}
        dustBrightness={props.dustBrightness}
        constellationMode={props.constellationMode}
        filter={overlay ? null : skyFilter}
        hoveredCompanionId={overlay ? undefined : hoveredCompanionId}
        onHoverCompanion={overlay ? undefined : setHoveredCompanionId}
        onPick={overlay ? undefined : pick}
        onPet={handlePet}
      />
      {overlay ? overlay : home ? <Landing onLogin={onLogin} onPick={pickRandom} /> : !selected && (
        <section className="hero-copy reviewing" aria-live="polite">
          {progress}
          {done ? (
            <>
              <div className="review-headline">
                <svg className="review-glints" viewBox="0 0 46 56" aria-hidden="true">
                  <path d="M26 2Q28 16 40 18Q28 20 26 34Q24 20 12 18Q24 16 26 2Z" />
                  <circle cx="12" cy="44" r="2.6" />
                </svg>
                <h1>{t(count ? "sky.allDone" : "sky.empty")}</h1>
                {count > 0 && (
                  <HeroStar
                    label={t(guest ? "landing.again" : "state.restartBtn")}
                    onPick={props.onRestart}
                  />
                )}
              </div>
              <p>{count ? renderHighlightNumbers(t(guest ? "landing.demoInfo" : "sky.summary", {
                kept, left: farewellCount,
              })) : t("sky.emptyHint")}</p>
              <div className="hero-actions">
                {last && undoButton}
                {guest ? <button className="action" onClick={onLogin}><GithubIcon size={17} />{t("landing.login")}</button>
                  : <button className="action" onClick={props.onDrawer}>{t("topbar.farewellList")}</button>}
                {(guest || repos.some(r => r.decision === "keep")) &&
                    <button className="action warm" onClick={props.onRestart}><RotateCcw size={16} />
                      {t(guest ? "landing.again" : "state.restartBtn")}</button>}
              </div>
            </>
          ) : (
            <>
              <div className="review-headline">
                <svg className="review-glints" viewBox="0 0 46 56" aria-hidden="true">
                  <path d="M26 2Q28 16 40 18Q28 20 26 34Q24 20 12 18Q24 16 26 2Z" />
                  <circle cx="12" cy="44" r="2.6" />
                </svg>
                <h1>{renderHighlightNumbers(t("sky.welcome", { count }), true)}</h1>
                <HeroStar label={t("sky.pick")} onPick={pickRandom} />
              </div>
              <p>{renderHighlightNumbers(t("sky.hint", { count, remaining: pending.length }))}</p>
              <div className="hero-actions">
                {last && undoButton}
                <button className="action warm" onClick={pickRandom}>
                  <Sparkles size={18} />{t("sky.pick")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {!overlay && !home && !selected && <div className="legend" role="group" aria-label={t("landing.starAtlasTitle")}>
        {(["active", "quiet", "archived", "unknown"] as const).map(s =>
          (s !== "unknown" || filterCounts.unknown > 0) && (
            <button
              key={s}
              type="button"
              className={`legend-btn${skyFilter === s ? " active" : ""}`}
              aria-pressed={skyFilter === s}
              disabled={filterCounts[s] === 0 && skyFilter !== s}
              onClick={() => toggleFilter(s)}
            >
              <StarGlyph tone={s} className="legend-glyph" />
              <span>{t("sky." + s)}</span>
              <em className="legend-count">{filterCounts[s]}</em>
            </button>
          ))}
        <span className="legend-sep" aria-hidden="true" />
        {(["own", "pr"] as const).map(kind => (
          <button
            key={kind}
            type="button"
            className={`legend-btn${skyFilter === kind ? " active" : ""}`}
            aria-pressed={skyFilter === kind}
            disabled={filterCounts[kind] === 0 && skyFilter !== kind}
            onClick={() => toggleFilter(kind)}
          >
            <StarGlyph tone="active" variant={kind} className="legend-glyph wide" />
            <span>{t(kind === "own" ? "sky.ownStar" : "sky.prStar")}</span>
            <em className="legend-count">{filterCounts[kind]}</em>
          </button>
        ))}
      </div>}
      <div className="review-stage" ref={stage} tabIndex={-1} aria-live="polite">
        {card && <div className="review-bar">
          <button className="return" onClick={close} title={`${t("sky.return")} (Esc)`}>
            <X size={17} />{t("sky.return")}<kbd className="kbd">Esc</kbd>
          </button>
          {progress}
        </div>}
        <div className="card-deck">
          {!home && <Suspense fallback={null}>
            <CardDeck onReady={setDeckReady} direction={direction} current={card && selected && revealed ? {
              card, expanded,
              aiLoading: props.loadingIds.has(card.id),
              aiStreamingText: props.streamingSummaries[card.id],
              hoveredCompanionId,
              onSelectCompanion: id => pick(id),
              onHoverCompanion: setHoveredCompanionId,
              aiSetup: props.aiConfigured ? undefined : {
                label: t(guest ? "card.aiSignInLink" : "card.aiUnlockLink"),
                onClick: guest ? onLogin : props.onSettings,
              },
              onToggleExpand: toggleExpand, onDecide: decide,
            } : null} />
          </Suspense>}
        </div>
        {card && revealed && <div className="review-controls">
          <div className="dock">
            {undoButton}
            <button className="action" onClick={() => decide("farewell")} title={`${t("dock.leave")} (A / ←)`}>
              <ArrowLeft size={18} />{t("dock.leave")}<kbd className="kbd">A</kbd>
            </button>
            <button className="action warm" onClick={() => decide("keep")} title={`${t("dock.keep")} (D / →)`}>
              <Star size={16} fill="currentColor" />{t("dock.keep")}<kbd className="kbd warm">D</kbd><ArrowRight size={18} />
            </button>
          </div>
        </div>}
      </div>
      {!overlay && guest && !home && !done && reviewed >= 3 && !nudgeDismissed && (
        <aside className={`demo-nudge${selected ? " reviewing" : ""}`} role="status" aria-live="polite">
          <Sparkles size={15} className="demo-nudge-icon" aria-hidden="true" />
          <span className="demo-nudge-text">{t("landing.demoNudge")}</span>
          <button type="button" className="demo-nudge-cta" onClick={onLogin}>
            <GithubIcon size={14} />
            <span>{t("landing.login")}</span>
          </button>
          <button
            type="button"
            className="demo-nudge-close"
            onClick={() => setNudgeDismissed(true)}
            aria-label={t("landing.close")}
          >
            <X size={14} />
          </button>
        </aside>
      )}
      {props.searchOpen && (
        <Suspense fallback={null}>
          <SearchModal open repos={repos} login={login} onClose={props.onCloseSearch} onSelect={id => pick(id)} />
        </Suspense>
      )}
    </>
  );
}
