import { useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { CardView } from "../types";

interface MemoryCardProps {
  card: CardView;
  position: "active" | "next" | "third";
  expanded: boolean;
  aiConfigured: boolean;
  aiLoading: boolean;
  onToggleExpand: () => void;
  onDecide: (decision: "keep" | "farewell") => void;
  onOpenAiSettings: () => void;
}

function signalIcon(kind: string) {
  if (kind === "danger") return "⊘";
  if (kind === "warn") return "☾";
  if (kind === "gold") return "✦";
  if (kind === "alive") return "●";
  return "○";
}

export function MemoryCard({
  card,
  position,
  expanded,
  aiConfigured,
  aiLoading,
  onToggleExpand,
  onDecide,
  onOpenAiSettings,
}: MemoryCardProps) {
  const { t } = useI18n();
  const [dragX, setDragX] = useState(0);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [ogFailed, setOgFailed] = useState(false);

  const startRef = useRef<{ x: number; y: number; axis: "x" | "y" | null } | null>(null);

  const isActive = position === "active";
  const showOg = Boolean(card.ogImage && !ogFailed);

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!isActive) return;
    if ((e.target as HTMLElement).closest("button, a, .duration-trigger")) return;
    startRef.current = { x: e.clientX, y: e.clientY, axis: null };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!startRef.current) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;

    if (!startRef.current.axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      startRef.current.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      if (startRef.current.axis === "x") setDragging(true);
    }

    if (startRef.current.axis !== "x") return;
    setDragX(dx);
    setDragY(dy * 0.12);
  };

  const finishDrag = () => {
    if (!startRef.current) return;
    const wasX = startRef.current.axis === "x";
    const finalX = dragX;
    startRef.current = null;
    setDragging(false);

    if (wasX && Math.abs(finalX) > 100) {
      setDragX(0);
      setDragY(0);
      onDecide(finalX > 0 ? "keep" : "farewell");
    } else {
      setDragX(0);
      setDragY(0);
    }
  };

  const stampOpacity = Math.min(1, Math.abs(dragX) / 100);
  const dragStyle: React.CSSProperties | undefined =
    isActive && (dragging || dragX !== 0)
      ? { transform: `translate(${dragX}px, ${dragY}px) rotate(${dragX * 0.042}deg)` }
      : undefined;

  return (
    <article
      className={`memory-card is-${position} ${expanded && isActive ? "expanded" : ""} ${dragging ? "dragging" : ""}`}
      style={dragStyle}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
    >
      <div className="stamp stamp-keep" style={{ opacity: dragX > 14 ? stampOpacity : 0 }}>
        {t("card.stampKeep")}
      </div>
      <div className="stamp stamp-leave" style={{ opacity: dragX < -14 ? stampOpacity : 0 }}>
        {t("card.stampLeave")}
      </div>

      <div className="card-body">
        <div className="memory-header">
          <div className="duration-trigger" tabIndex={0}>
            <span>{t("card.accompaniedPrefix")}</span>
            <span className="duration-value">{card.starredDuration}</span>
            <span className="exact-tooltip">
              {t("card.starredAtTooltip", { exact: card.starredExact })}
            </span>
          </div>
          {card.isArchived && <span className="archived-pill">{t("card.archivedBadge")}</span>}
        </div>

        <div
          className={`repo-visual ${card.isArchived ? "is-archived-visual" : ""}`}
          style={{ background: card.gradient }}
        >
          {showOg ? (
            <>
              <img
                className="repo-og-img"
                src={card.ogImage!}
                alt={`${card.owner}/${card.name}`}
                onError={() => setOgFailed(true)}
              />
              <div className="repo-og-scrim" />
            </>
          ) : (
            <svg className="repo-visual-svg" viewBox="0 0 420 160" preserveAspectRatio="none" aria-hidden="true">
              <circle cx="360" cy="24" r="96" fill="rgba(255,255,255,0.08)" />
              <circle cx="64" cy="144" r="78" fill="rgba(255,255,255,0.05)" />
              <path d="M0 116 Q 120 82 240 112 T 420 96 L 420 160 L 0 160 Z" fill="rgba(0,0,0,0.18)" />
            </svg>
          )}

          <div className="repo-visual-top">
            <span className="lang-chip">
              <span className="lang-dot" style={{ background: card.langColor }} />
              {card.lang}
            </span>
            <span className="star-chip">★ {card.stars}</span>
          </div>

          <div className="repo-visual-bottom">
            <div className="repo-title-wrap">
              <span className="repo-owner">{card.owner} /</span>
              <h2 className="repo-name">{card.name}</h2>
            </div>
          </div>
        </div>

        {card.signal && (
          <div className={`signal-card ${card.signal.kind}`}>
            <span className="signal-icon" aria-hidden="true">
              {signalIcon(card.signal.kind)}
            </span>
            <div className="signal-body">
              <div className="signal-title">{card.signal.title}</div>
              <div className="signal-detail">{card.signal.detail}</div>
            </div>
          </div>
        )}

        <div className="ai-summary">
          <div className="ai-label-row">
            <span className="ai-label">
              {card.isAiSummary
                ? t("card.aiLabelReady")
                : aiLoading
                  ? t("card.aiLabelLoading")
                  : t("card.aiLabelFallback")}
            </span>
            {!aiConfigured && !card.isAiSummary && (
              <button className="ai-unlock-link" onClick={onOpenAiSettings}>
                {t("card.aiUnlockLink")}
              </button>
            )}
          </div>
          <p className="ai-text">{card.summaryText}</p>
        </div>

        <div className="details-wrapper">
          <div className="details-inner">
            <div className="details-content">
              <p className="footprint-text">{card.footprint}</p>
              <p className="context-quote">{card.contextQuote}</p>
              <dl className="meta-list">
                <div className="meta-row">
                  <dt className="meta-key">{t("card.metaLastCommit")}</dt>
                  <dd className="meta-val" title={card.lastCommit}>
                    {card.lastCommit}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt className="meta-key">{t("card.metaLastRelease")}</dt>
                  <dd className="meta-val" title={card.lastRelease}>
                    {card.lastRelease}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt className="meta-key">{t("card.metaCreatedAt")}</dt>
                  <dd className="meta-val">{card.createdAt}</dd>
                </div>
                <div className="meta-row">
                  <dt className="meta-key">{t("card.metaLicense")}</dt>
                  <dd className="meta-val">{card.license}</dd>
                </div>
              </dl>
              <div className="detail-links">
                <a className="gh-link" href={card.url} target="_blank" rel="noopener noreferrer">
                  {t("card.openOnGithub")}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card-footer">
        <button className="expand-trigger" type="button" onClick={onToggleExpand}>
          <span>{expanded ? t("card.collapse") : t("card.expand")}</span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>
    </article>
  );
}
