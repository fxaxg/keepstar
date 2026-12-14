import { useEffect, useRef, useState } from "react";
import { Activity, Archive, ArrowUpRight, ChevronDown, History, Info, Maximize2, Moon, Sparkles, Star } from "lucide-react";
import { AnimatePresence, MotionConfig, motion, useIsPresent, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useI18n } from "../i18n";
import { Dialog } from "./Dialog";
import type { CardView } from "../types";

interface MemoryCardProps {
  card: CardView;
  expanded: boolean;
  continuous: boolean;
  onContinuousChange: (enabled: boolean) => void;
  aiSetup?: { label: string; onClick: () => void };
  aiLoading: boolean;
  aiStreamingText?: string;
  hoveredCompanionId?: string;
  onSelectCompanion?: (id: string) => void;
  onHoverCompanion?: (id: string | undefined) => void;
  onToggleExpand: () => void;
  onDecide: (decision: "keep" | "farewell") => void;
}

function Cover({ card }: { card: CardView }) {
  const { t } = useI18n();
  const [large, setLarge] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const fallback = "https://opengraph.githubassets.com/keepstar/" + card.id;
  const [url, setUrl] = useState<string | null>(card.ogImageUrl || fallback);
  const label = t("card.cover", { repo: card.id });
  return (
    <div className="repo-cover">
      {!loaded && <div className="cover-art" aria-hidden="true">
        <Star size={30} fill="currentColor" /><span>{card.id}</span>
      </div>}
      {url && <button type="button" aria-label={label} onClick={() => setLarge(true)}
        disabled={!loaded}>
        <img draggable={false} src={url} alt={label} referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)} style={{ opacity: loaded ? 1 : 0 }}
          onError={() => setUrl(url === fallback ? null : fallback)} />
        {loaded && <Maximize2 size={17} />}
      </button>}
      {large && url && <Dialog label={label} kind="cover" onClose={() => setLarge(false)}>
        <img src={url} alt={label} referrerPolicy="no-referrer" />
      </Dialog>}
    </div>
  );
}

const signalIcons = { danger: Archive, warn: Moon, gold: Sparkles, alive: Activity, neutral: Info };

interface CardDeckProps {
  direction: number;
  current: MemoryCardProps | null;
  onReady: (ready: boolean) => void;
}

export default function CardDeck({ direction, current, onReady }: CardDeckProps) {
  useEffect(() => { onReady(true); }, [onReady]);
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence custom={direction}>
        {current && <MemoryCard key={current.card.id} {...current} />}
      </AnimatePresence>
    </MotionConfig>
  );
}

function MemoryCard({
  card,
  expanded,
  continuous,
  onContinuousChange,
  aiSetup,
  aiLoading,
  aiStreamingText,
  hoveredCompanionId,
  onSelectCompanion,
  onHoverCompanion,
  onToggleExpand,
  onDecide,
}: MemoryCardProps) {
  const { t, locale } = useI18n();
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = expanded ? body.current.scrollHeight : 0;
  }, [expanded]);
  const active = useIsPresent();
  const reduced = useReducedMotion();
  const x = useMotionValue(0);
  const rotation = useTransform(x, [-260, 260], [-11, 11]);
  const keepOpacity = useTransform(x, [15, 95], [0, 1]);
  const leaveOpacity = useTransform(x, [-95, -15], [1, 0]);

  const SignalIcon = card.signal && signalIcons[card.signal.kind];

  return (
    <motion.article
      className={`memory-card ${expanded ? "expanded" : ""}`}
      inert={!active}
      style={{ x, rotate: reduced ? 0 : rotation }}
      initial={reduced ? false : {
        opacity: 0,
        y: 12,
        scale: .78,
      }}
      animate={{
        y: 0,
        scale: 1,
        x: 0,
        opacity: 1,
      }}
      transition={{ duration: reduced ? 0 : .32, ease: [.16, .8, .36, 1] }}
      variants={{
        dismissed: (direction: number) => ({
          x: direction && !reduced ? direction * 620 : 0,
          opacity: 0,
          transition: { duration: reduced ? 0.12 : 0.32, ease: "easeOut" },
        }),
      }}
      exit="dismissed"
      drag={active ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.88}
      dragMomentum={false}
      dragTransition={{ bounceStiffness: 420, bounceDamping: 28 }}
      onDragEnd={(event, { offset, velocity }) => {
        if (!active || event.type === "pointercancel" || Math.abs(offset.y) > Math.abs(offset.x)) return;
        if (Math.abs(offset.x) > 100 || (Math.abs(offset.x) > 40 && offset.x * velocity.x > 20000)) {
          onDecide(offset.x > 0 ? "keep" : "farewell");
        }
      }}
    >
      <motion.div aria-hidden className="stamp stamp-keep" style={{ opacity: keepOpacity }}>
        {t("card.stampKeep")}
      </motion.div>
      <motion.div aria-hidden className="stamp stamp-leave" style={{ opacity: leaveOpacity }}>
        {t("card.stampLeave")}
      </motion.div>

      <div className="card-body" ref={body}>
        <Cover key={card.ogImageUrl} card={card} />
        <header className="repo-header">
          <h2 className="repo-title">
            <span className="repo-owner">{card.owner} /</span>{" "}
            <span className="repo-name">{card.name}</span>
          </h2>
          <div className="repo-stats">
            <span className="lang-chip">
              <span className="lang-dot" style={{ background: card.langColor }} />
              {card.lang}
            </span>
            <span className="star-chip"><Star size={13} fill="currentColor" /> {card.stars}</span>
          </div>
        </header>

        <div className="ai-summary">
          <div className="ai-label-row">
            <span className="ai-label">
              {(card.isAiSummary || aiLoading || Boolean(aiStreamingText)) && <Sparkles size={14} />}
              {card.isAiSummary
                ? t("card.aiLabelReady")
                : aiLoading || aiStreamingText
                  ? t("card.aiLabelLoading")
                  : t("card.aiLabelFallback")}
            </span>
            {aiSetup && !card.isAiSummary && !aiLoading && !aiStreamingText && (
              <button className="ai-setup" type="button" onPointerDown={e => e.stopPropagation()} onClick={aiSetup.onClick}>
                <Sparkles size={14} aria-hidden="true" />{aiSetup.label}
              </button>
            )}
          </div>
          <p className="ai-text">
            {aiStreamingText ? (
              <>
                {aiStreamingText}
                <span className="ai-cursor" aria-hidden="true" />
              </>
            ) : (
              card.summaryText
            )}
          </p>
        </div>

        <div className="memory-timeline">
          <div className="memory-event">
            <span className="event-icon" aria-hidden="true"><History size={17} /></span>
            <div>
              <div className="duration-trigger" tabIndex={0}>
                {t("card.accompaniedPrefix")} <span className="duration-value">{card.starredDuration}</span>
                <span className="exact-tooltip">
                  {t("card.starredAtTooltip", { exact: card.starredExact })}
                </span>
              </div>
              {card.companions.length > 0 ? (
                <div className="context-quote companions-quote">
                  <span>
                    {locale === "zh-CN"
                      ? `${card.starredYearMonth}那一周，你还点亮了`
                      : `That week in ${card.starredYearMonth}, you also starred`}
                  </span>
                  <span className="companion-chips">
                    {card.companions.slice(0, 5).map((comp) => (
                      <button
                        key={comp.id}
                        type="button"
                        className={`companion-chip${hoveredCompanionId === comp.id ? " active" : ""}`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onMouseEnter={() => onHoverCompanion?.(comp.id)}
                        onMouseLeave={() => onHoverCompanion?.(undefined)}
                        onFocus={() => onHoverCompanion?.(comp.id)}
                        onBlur={() => onHoverCompanion?.(undefined)}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCompanion?.(comp.id);
                        }}
                      >
                        {comp.name}
                      </button>
                    ))}
                    {card.companions.length > 5 && (
                      <span className="companion-more">
                        {locale === "zh-CN"
                          ? `等 ${card.companions.length} 个项目`
                          : `+${card.companions.length - 5} more`}
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <p className="context-quote">{card.contextQuote}</p>
              )}
            </div>
          </div>

          {card.signal && (
            <div className={`memory-event ${card.signal.kind}`}>
              <span className="event-icon" aria-hidden="true">
                {SignalIcon && <SignalIcon size={17} />}
              </span>
              <div>
                <div className="signal-title">{card.signal.title}</div>
                <div className="signal-detail">{card.signal.detail}</div>
              </div>
            </div>
          )}
        </div>

        <div className="details-wrapper" inert={!expanded}>
          <div className="details-inner">
            <div className="details-content">
              <p className="footprint-text">{card.footprint}</p>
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
                  {t("card.openOnGithub")} <ArrowUpRight size={14} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card-footer" onPointerDown={e => e.stopPropagation()}>
        <label className="auto-next">
          <input type="checkbox" checked={continuous} onChange={e => onContinuousChange(e.target.checked)} />
          {t("sky.auto")}
        </label>
        <button className="expand-trigger" type="button" aria-expanded={expanded} onClick={onToggleExpand}>
          <span>{expanded ? t("card.collapse") : t("card.expand")}</span>
          <kbd className="kbd surface">Space</kbd>
          <ChevronDown size={15} />
        </button>
      </div>
    </motion.article>
  );
}
