import "./review.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Layers, RotateCcw, Sparkles, Star, Undo2, X } from "lucide-react";
import { useI18n } from "../i18n";
import { reviewOrder, starStatus, toCardView } from "../lib/deck";
import { groupWeeklyConstellations } from "../lib/sky";
import type { ConstellationMode, RepoRecord } from "../types";
import type { Play } from "./Ambience";
import { GithubIcon } from "./Brand";
import { Landing } from "./Landing";
import { MemoryCard } from "./MemoryCard";
import { Sky } from "./Sky";

type Decision = "keep" | "farewell";

interface ReviewProps {
  repos: RepoRecord[];
  login: string | null;
  guest: boolean;
  home: boolean;
  play: Play;
  busy: boolean;
  onDemo: () => void;
  onLogin: () => void;
  onRestart: () => void;
  onDrawer: () => void;
  onDecision: (id: string, decision: Decision | null) => Promise<boolean>;
  onRead: (repo: RepoRecord) => void;
  loadingIds: Set<string>;
  streamingSummaries: Record<string, string>;
  dustBrightness: number;
  constellationMode: ConstellationMode;
  aiConfigured: boolean;
  onSettings: () => void;
}

export function Review(props: ReviewProps) {
  const { repos, guest, home, login, play, onLogin, onDemo, busy } = props;
  const { t, locale } = useI18n();
  const reduced = useReducedMotion();
  const [order] = useState(() => guest ? repos.map(r => r.nameWithOwner) : reviewOrder(repos));
  const [selectedId, setSelectedId] = useState<string>();
  const [hoveredCompanionId, setHoveredCompanionId] = useState<string>();
  const [history, setHistory] = useState<string[]>([]);
  const [continuous, setContinuous] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [direction, setDirection] = useState(0);
  const [switchingStar, setSwitchingStar] = useState(false);
  const writing = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(repos.map(r => [r.nameWithOwner, r])), [repos]);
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
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const card = useMemo(() => selected && toCardView(selected, repos, login ?? "", locale),
    [selected, repos, login, locale]);
  const done = pending.length === 0;
  const kept = repos.filter(r => r.decision === "keep").length;
  const last = history.filter(id => byId.get(id)?.decision !== "unstarred").at(-1);
  const count = repos.filter(r => r.decision !== "unstarred").length;
  const reviewed = count - pending.length;
  const [revealedId, setRevealedId] = useState<string>();
  const revealed = reduced || revealedId === selectedId;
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

  const pick = useCallback((id: string, chain?: boolean) => {
    if (busy || writing.current) return;
    const target = byId.get(id);
    if (!target) return;
    if (home) onDemo();
    const isHop = Boolean(selectedId && selectedId !== id);
    setDirection(0);
    setSwitchingStar(isHop);
    setHoveredCompanionId(undefined);
    setExpanded(false);
    if (!isHop && chain !== undefined) setContinuous(chain);
    setSelectedId(id);
    play("pick", order.indexOf(id));
    props.onRead(target);
  }, [busy, byId, home, onDemo, selectedId, play, order, props.onRead]);

  const handlePet = useCallback(() => play("pet"), [play]);

  function close() {
    if (writing.current) return;
    setDirection(0);
    setSwitchingStar(false);
    setHoveredCompanionId(undefined);
    setSelectedId(undefined);
    setExpanded(false);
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
      const nextInConstellation = siblings.find(other => other !== id && byId.get(other)?.decision === null);
      const next = continuous ? (nextInConstellation ?? pending.find(other => other !== id)) : undefined;
      setHistory(prev => [...prev, id]);
      setDirection(choice === "keep" ? 1 : -1);
      setExpanded(false);
      setSelectedId(next);
      if (next) props.onRead(byId.get(next)!);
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
      if (home || busy || e.repeat || e.ctrlKey || e.altKey || e.metaKey || document.querySelector("dialog[open]")) return;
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
      <span>{t(guest ? "landing.demo" : "sky.progress")}</span>
      <progress max={count} value={reviewed} aria-label={t("sky.progress")} />
      <span>{reviewed} / {count}</span>
    </div>
  );

  return (
    <>
      <Sky
        repos={repos}
        selected={selected}
        advancing={!!selected && (direction !== 0 || switchingStar)}
        login={login}
        dustBrightness={props.dustBrightness}
        constellationMode={props.constellationMode}
        hoveredCompanionId={hoveredCompanionId}
        onHoverCompanion={setHoveredCompanionId}
        onPick={pick}
        onPet={handlePet}
      />
      {home ? <Landing onLogin={onLogin} onDemo={onDemo} /> : !selected && (
        <section className="hero-copy reviewing" aria-live="polite">
          {progress}
          {done ? (
            <>
              <h1>{t(count ? "sky.allDone" : "sky.empty")}</h1>
              <p>{count ? t(guest ? "landing.demoInfo" : "sky.summary", {
                kept, left: count - kept,
              }) : t("sky.emptyHint")}</p>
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
              <h1>{t(guest ? "sky.demoTitle" : "sky.welcome", { count })}</h1>
              <p>{t(guest ? "sky.demoHint" : "sky.hint", { remaining: pending.length })}</p>
              <div className="hero-actions">
                {last && undoButton}
                <button className="action warm" onClick={() => pick(pending[Math.floor(Math.random() * pending.length)])}>
                  <Sparkles size={18} />{t("sky.pick")}
                </button>
                <button className="action" onClick={() => pick(pending[0], true)}>
                  <Layers size={18} />{t("sky.chain")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
      {!home && !selected && <div className="legend">
        {(["active", "quiet", "archived", "unknown"] as const).map(s =>
          (s !== "unknown" || repos.some(r => starStatus(r) === s)) &&
          <span key={s} className={s}><i />{t("sky." + s)}</span>)}
      </div>}
      <div className="review-stage" ref={stage} tabIndex={-1} aria-live="polite">
        {card && <div className="review-bar">
          <button className="return" onClick={close}><X size={17} />{t("sky.return")}</button>
          {progress}
        </div>}
        <div className="card-deck">
          <AnimatePresence custom={direction}>
            {card && selected && revealed && <MemoryCard key={card.id} card={card}
              expanded={expanded} aiConfigured={props.aiConfigured}
              aiLoading={props.loadingIds.has(card.id)}
              aiStreamingText={props.streamingSummaries[card.id]}
              hoveredCompanionId={hoveredCompanionId}
              onSelectCompanion={(id) => pick(id)}
              onHoverCompanion={setHoveredCompanionId}
              onOpenAiSettings={guest ? undefined : props.onSettings}
              onToggleExpand={toggleExpand} onDecide={decide} />}
          </AnimatePresence>
        </div>
        {card && revealed && <div className="review-controls">
          <div className="dock">
            {undoButton}
            <button className="action" onClick={() => decide("farewell")}><ArrowLeft size={18} />{t("dock.leave")}</button>
            <button className="action warm" onClick={() => decide("keep")}>
              <Star size={16} fill="currentColor" />{t("dock.keep")}<ArrowRight size={18} />
            </button>
          </div>
          <label><input type="checkbox" checked={continuous} onChange={e => setContinuous(e.target.checked)} />{t("sky.auto")}</label>
        </div>}
      </div>
    </>
  );
}
