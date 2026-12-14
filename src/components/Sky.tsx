import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useI18n } from "../i18n";
import { isTypingTarget } from "../lib/shortcuts";
import { layoutStars, type StarInput } from "../lib/sky";
import { Sky3DEngine, type HudSnapshot } from "../lib/sky3d";
import type { ConstellationMode, RepoRecord, SkyFilter } from "../types";
import { Moon } from "./Moon";
import "./sky.css";

interface SkyProps {
  repos: RepoRecord[];
  guest?: boolean;
  selected?: RepoRecord;
  advancing?: boolean;
  login?: string | null;
  dustBrightness?: number;
  constellationMode?: ConstellationMode;
  filter?: SkyFilter;
  hoveredCompanionId?: string;
  onHoverCompanion?: (id: string | undefined) => void;
  onPick: (id: string) => void;
  onPet: () => void;
}

const INITIAL_HUD: HudSnapshot = {
  hoveredStar: null,
  companions: [],
  caption: null,
  gaze: 0,
  isDefaultView: true,
  zoomPercent: 100,
  canZoomIn: true,
  canZoomOut: false,
  isPanoramaModified: false,
  moonParallax: { x: 0, y: 0, sink: 0 },
};

export function Sky({
  repos,
  guest,
  selected,
  advancing,
  login,
  dustBrightness = 1.6,
  constellationMode = "always",
  filter = null,
  hoveredCompanionId,
  onHoverCompanion,
  onPick,
  onPet,
}: SkyProps) {
  const { t } = useI18n();
  const stageRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Sky3DEngine | null>(null);
  const onHoverCompanionRef = useRef(onHoverCompanion);
  onHoverCompanionRef.current = onHoverCompanion;

  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dragging, setDragging] = useState(false);

  const suppressClickRef = useRef(false);

  // Measure viewport
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setBounds({ width, height });
      engineRef.current?.resize(width, height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const engine = new Sky3DEngine(el, {
      onHudUpdate: setHud,
      onHoverCompanionChange: id => onHoverCompanionRef.current?.(id),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const { width, height } = bounds;
  const loginLower = login?.toLowerCase() ?? "";
  const layoutKey = useMemo(
    () =>
      repos
        .map(r => `${r.nameWithOwner}:${r.starredAt}:${r.stargazerCount}:${r.prs.length}:${r.issues.length}:${r.fork ? 1 : 0}`)
        .join("|") +
      "|" +
      loginLower,
    [repos, loginLower]
  );

  const { points, clusters } = useMemo(() => {
    const inputs: StarInput[] = repos.map(r => ({
      id: r.nameWithOwner,
      starredAt: r.starredAt,
      stargazerCount: r.stargazerCount,
      isOwn: Boolean(loginLower) && r.owner.toLowerCase() === loginLower,
      hasPr: r.prs.length > 0,
      hasBond: r.issues.length > 0 || Boolean(r.fork),
    }));
    return layoutStars(inputs, width, height, guest);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutKey, width, height, guest]);

  // Sync React state to Three.js scene
  useEffect(() => {
    engineRef.current?.updateData({
      repos,
      points,
      clusters,
      selectedId: selected?.nameWithOwner,
      hoveredCompanionId,
      login,
      dustBrightness,
      constellationMode,
      filter,
      advancing,
    });
  }, [repos, points, clusters, selected?.nameWithOwner, hoveredCompanionId, login, dustBrightness, constellationMode, filter, advancing]);

  // Mouse wheel zoom (centered at pointer)
  useEffect(() => {
    if (!repos.length) return;
    const onWheel = (e: WheelEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const target = e.target as Element | null;
      if (target?.closest(".memory-card, .dust-popover, .audio-popover, .center-card, .drawer, .modal-box")) return;
      const el = stageRef.current;
      const engine = engineRef.current;
      if (!el || !engine) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      if (mx < 0 || mx > rect.width || my < 0 || my > rect.height) return;

      e.preventDefault();
      const factor = Math.max(0.75, Math.min(1.33, Math.exp(-e.deltaY * 0.0016)));
      engine.zoomAtScreen(factor, mx, my);
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [repos.length]);

  const canDrag = Boolean(selected || hud.isPanoramaModified);
  const canDragRef = useRef(canDrag);
  canDragRef.current = canDrag;

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !engineRef.current || !canDragRef.current) return;
    let lastX = e.clientX;
    let lastY = e.clientY;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const totalDist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!moved && totalDist > 5) {
        moved = true;
        setDragging(true);
      }
      if (moved) {
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        engineRef.current?.dragBy(dx, dy);
      }
    };

    const onEnd = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      if (moved) {
        suppressClickRef.current = true;
        requestAnimationFrame(() => {
          suppressClickRef.current = false;
        });
        setDragging(false);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (dragging) return;
      engineRef.current?.setPointer(e.clientX, e.clientY, true);
    },
    [dragging]
  );

  const handlePointerLeave = useCallback(() => {
    engineRef.current?.setPointer(0, 0, false);
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (suppressClickRef.current || !engineRef.current || !stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const idx = engineRef.current.pickStarAt(e.clientX - rect.left, e.clientY - rect.top);
      if (idx == null) return;
      const target = repos[idx];
      if (!target) return;
      onHoverCompanion?.(undefined);
      onPick(target.nameWithOwner);
    },
    [repos, onPick, onHoverCompanion]
  );

  const zoomIn = useCallback(() => engineRef.current?.zoomStep(1), []);
  const zoomOut = useCallback(() => engineRef.current?.zoomStep(-1), []);
  const resetZoom = useCallback(() => engineRef.current?.resetView(), []);

  // Keyboard shortcuts for zooming (+, -, 0) and Esc to reset view when no card is selected
  useEffect(() => {
    if (!repos.length) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]") || isTypingTarget(e.target)) {
        return;
      }
      if (e.key === "Escape") {
        if (!selected && !hud.isDefaultView) {
          e.preventDefault();
          resetZoom();
        }
        return;
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        zoomOut();
      } else if (e.key === "0") {
        if (!hud.isDefaultView) {
          e.preventDefault();
          resetZoom();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [repos.length, selected, hud.isDefaultView, zoomIn, zoomOut, resetZoom]);

  const hasInteractiveStar = Boolean(hud.hoveredStar || hoveredCompanionId);

  return (
    <>
      <div className="night" aria-hidden="true">
        <i className="meteor" />
        <i className="meteor second" />
      </div>
      <div
        ref={stageRef}
        className={`sky3d-stage${hud.isPanoramaModified ? " sky-modified" : ""}${canDrag ? " can-drag" : ""}${dragging ? " dragging" : ""}${hasInteractiveStar ? " over-star" : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
      />
      {selected && hud.caption && (
        <span
          className="constellation-caption-3d"
          style={{
            left: Math.max(80, Math.min(width - 80, hud.caption.x)),
            top: Math.max(60, Math.min(height - 32, hud.caption.y)),
          }}
          aria-hidden="true"
        >
          {hud.caption.text}
        </span>
      )}
      {selected &&
        hud.companions.map(
          item =>
            item.visible && (
              <button
                key={item.id}
                type="button"
                className={`companion-tag-3d${hoveredCompanionId === item.id ? " hovered" : ""}`}
                style={{ left: item.x, top: item.y + 18 }}
                onMouseEnter={() => onHoverCompanion?.(item.id)}
                onMouseLeave={() => onHoverCompanion?.(undefined)}
                onFocus={() => onHoverCompanion?.(item.id)}
                onBlur={() => onHoverCompanion?.(undefined)}
                onClick={e => {
                  e.stopPropagation();
                  onHoverCompanion?.(undefined);
                  onPick(item.id);
                }}
              >
                {item.name}
              </button>
            )
        )}
      {hud.hoveredStar && !selected && !dragging && (
        <span
          className="star-label"
          style={{
            top: Math.max(64, Math.min(height - 54, hud.hoveredStar.y + 24)),
            left: Math.max(150, Math.min(width - 150, hud.hoveredStar.x)),
          }}
        >
          {hud.hoveredStar.id} · {t("sky." + hud.hoveredStar.status)}
        </span>
      )}
      <Moon gaze={hud.gaze} parallax={hud.moonParallax} onPet={onPet} />
      {repos.length > 0 && (
        <div className="sky-zoom-controls" role="group" aria-label={t("sky.zoomControls")}>
          <button
            type="button"
            className="sky-zoom-btn"
            onClick={zoomOut}
            disabled={!hud.canZoomOut}
            aria-label={t("sky.zoomOut")}
            title={`${t("sky.zoomOut")} (-)`}
          >
            <Minus />
          </button>
          <button
            type="button"
            className="sky-zoom-readout"
            onClick={resetZoom}
            disabled={hud.isDefaultView}
            aria-label={t("sky.zoomReset")}
            title={!hud.isDefaultView ? `${t("sky.zoomReset")} (Esc / 0)` : undefined}
          >
            {hud.zoomPercent}%
          </button>
          <button
            type="button"
            className="sky-zoom-btn"
            onClick={zoomIn}
            disabled={!hud.canZoomIn}
            aria-label={t("sky.zoomIn")}
            title={`${t("sky.zoomIn")} (+)`}
          >
            <Plus />
          </button>
          <span className="sky-zoom-divider" aria-hidden="true" />
          <button
            type="button"
            className={`sky-zoom-btn reset${!hud.isDefaultView ? " with-kbd" : ""}`}
            onClick={resetZoom}
            disabled={hud.isDefaultView}
            aria-label={t("sky.zoomReset")}
            title={`${t("sky.zoomReset")} (Esc / 0)`}
          >
            <RotateCcw />
            {!hud.isDefaultView && <kbd className="kbd">Esc</kbd>}
          </button>
        </div>
      )}
    </>
  );
}
