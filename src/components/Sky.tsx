import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useI18n } from "../i18n";
import { starStatus } from "../lib/deck";
import { layoutStars, type StarPoint } from "../lib/sky";
import type { RepoRecord } from "../types";
import { Moon } from "./Moon";
import "./sky.css";

// A stable, normalized sky lets a repo keep its place between renders.
function coords(id: string) {
  let hash = 2166136261;
  for (const ch of id) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  return [(hash & 65535) / 65536, (hash >>> 16) / 65536];
}

interface DustSpec {
  x: number;
  y: number;
  size: number;
  color: string;
  baseAlpha: number;
  twinkle: boolean;
  phase: number;
  period: number;
  mobileSkip: boolean;
}

const DUST_COLORS = ["#fff1cc", "#dbeeff", "#ffdba2", "#ffffff"];

const DUST_SPECS: DustSpec[] = (() => {
  const list: DustSpec[] = [];
  for (let i = 0; i < 680; i++) {
    const [x, y] = coords("dust." + i);
    if (x > .23 && x < .77 && y > .16 && y < .59 && i % 5) continue;
    const size = i % 16 === 0 ? 6 + (i % 7) : 1 + (i % 5) * .48;
    list.push({
      x,
      y,
      size,
      color: DUST_COLORS[i % 4],
      baseAlpha: .25 + (i % 7) / 10,
      twinkle: i % 4 === 0,
      phase: i * .27,
      period: 3 + (i % 6),
      mobileSkip: i % 4 !== 0 && i % 2 === 1,
    });
  }
  return list;
})();

function drawSparkle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const inner = r * .12;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + inner, cy - inner, cx + r, cy);
  ctx.quadraticCurveTo(cx + inner, cy + inner, cx, cy + r);
  ctx.quadraticCurveTo(cx - inner, cy + inner, cx - r, cy);
  ctx.quadraticCurveTo(cx - inner, cy - inner, cx, cy - r);
  ctx.fill();
}

const Dust = memo(function Dust({
  width,
  height,
  brightness,
  paused,
}: {
  width: number;
  height: number;
  brightness: number;
  paused: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !width || !height) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const drawH = Math.round(height * .85);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(drawH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const mobile = width <= 720;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const baseScale = (mobile ? .82 : 1) * brightness;

    const renderFrame = (timeSec: number) => {
      ctx.clearRect(0, 0, width, drawH);
      if (baseScale <= 0.005) return;

      for (const s of DUST_SPECS) {
        if (mobile && s.mobileSkip) continue;
        let alpha = s.baseAlpha;
        if (s.twinkle && !reduced) {
          const wave = .5 + .5 * Math.sin(((timeSec + s.phase) / s.period) * Math.PI * 2);
          alpha *= .2 + .8 * wave;
        }
        alpha = Math.min(1, alpha * baseScale);
        if (alpha <= 0.01) continue;

        const cx = s.x * width;
        const cy = s.y * drawH;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        if (s.size > 5) {
          drawSparkle(ctx, cx, cy, s.size * .55);
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy, s.size * .5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    renderFrame(performance.now() * .001);
    if (paused || reduced || baseScale <= 0.005) return;

    let raf = 0;
    let lastDraw = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // 24fps is silky for gentle starlight twinkling while saving GPU/CPU.
      if (now - lastDraw < 42) return;
      lastDraw = now;
      renderFrame(now * .001);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [width, height, brightness, paused]);

  return <canvas ref={canvasRef} className="dust" aria-hidden="true" />;
});

interface SkyProps {
  repos: RepoRecord[];
  selected?: RepoRecord;
  advancing?: boolean;
  login?: string | null;
  dustBrightness?: number;
  hoveredCompanionId?: string;
  onHoverCompanion?: (id: string | undefined) => void;
  onPick: (id: string) => void;
  onPet: () => void;
}

interface FieldProps {
  repos: RepoRecord[];
  points: StarPoint[];
  width: number;
  login?: string | null;
}

// Pointer movement and camera animation only update the overlay, not all the stars.
const Field = memo(function Field({ repos, points, width, login }: FieldProps) {
  const { t } = useI18n();
  const now = new Date();
  const animatedEvery = Math.max(1, Math.ceil(points.length / 120));
  const halfW = width / 2;
  return points.map(({ x, y, size, hit, tilt }, i) => {
    const repo = repos[i];
    const status = starStatus(repo, now);
    const own = login?.toLowerCase() === repo.owner.toLowerCase();
    return <button key={repo.nameWithOwner} type="button" data-index={i}
      className={`project-star ${status} ${repo.decision ?? ""} ${i % animatedEvery === 0 ? "glint" : ""}`}
      disabled={!!repo.decision} aria-label={repo.nameWithOwner + " · " + t("sky." + status)}
      style={{ left: x, top: y, width: hit, height: hit, "--angle": tilt + "deg", "--size": size + "px",
        "--delay": -(i % 17) * .34 + "s", "--drift": (halfW - x) + "px" } as CSSProperties}>
      {(own || repo.prs.length > 0) && <i className={own ? "orbit own" : "orbit"} />}
    </button>;
  });
});

export function Sky({
  repos,
  selected,
  advancing,
  login,
  dustBrightness = 1,
  hoveredCompanionId,
  onHoverCompanion,
  onPick,
  onPet,
}: SkyProps) {
  const { t } = useI18n();
  const sky = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number>();
  const [threadTip, setThreadTip] = useState<{ id: string; name: string; x: number; y: number } | null>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [cameraMoving, setCameraMoving] = useState(false);

  useLayoutEffect(() => {
    const el = sky.current!;
    const measure = () => setBounds({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setThreadTip(null);
    setCameraMoving(true);
    const timer = window.setTimeout(() => setCameraMoving(false), advancing ? 380 : 700);
    return () => clearTimeout(timer);
  }, [selected?.nameWithOwner, advancing]);

  const { width, height } = bounds;
  const points = useMemo(() => layoutStars(repos.length, width, height), [repos.length, width, height]);

  // Precompute index lookup and timestamps so hover/click stays O(1) for lookup and avoids Date.parse churn.
  const indexById = useMemo(() => {
    const map = new Map<string, number>();
    repos.forEach((r, i) => map.set(r.nameWithOwner, i));
    return map;
  }, [repos]);

  const starredMs = useMemo(() => repos.map(r => Date.parse(r.starredAt)), [repos]);

  const index = selected ? indexById.get(selected.nameWithOwner) : hover;
  const point = index != null && (selected || !repos[index]?.decision) ? points[index] : undefined;
  const repo = point && index != null ? repos[index] : undefined;

  const related = useMemo(() => {
    if (!repo || !point || index == null) return [];
    const date = starredMs[index];
    if (!Number.isFinite(date)) return [];
    const matches: Array<{ index: number; repo: RepoRecord; point: StarPoint; diff: number; dist: number }> = [];
    for (let i = 0; i < repos.length; i++) {
      if (i === index) continue;
      const other = repos[i];
      if (other.decision === "unstarred") continue;
      if (!selected && other.decision) continue;
      const diff = Math.abs(starredMs[i] - date);
      if (diff <= 7 * 86400000) {
        const p = points[i];
        if (p) {
          matches.push({ index: i, repo: other, point: p, diff, dist: Math.hypot(p.x - point.x, p.y - point.y) });
        }
      }
    }
    return matches
      .sort((a, b) => (selected ? a.diff - b.diff || a.dist - b.dist : a.dist - b.dist))
      .slice(0, 5);
  }, [point, repo, index, points, repos, starredMs, selected]);

  const isDesktopSplit = width > 960;

  function camera(layer: "dust" | "stars") {
    if (!selected || !point || !width || !height) return "translate3d(0px,0px,0px) scale(1)";
    const zoom = layer === "dust" ? 1.32 : (isDesktopSplit ? 2.15 : 1.75);
    let targetX = width * .5;
    let targetY = height * .145;
    if (isDesktopSplit) {
      const cardW = Math.min(462, width * .44);
      const rightGap = Math.max(28, Math.min(220, width * .12));
      const openW = Math.max(260, width - cardW - rightGap);
      targetX = openW * .56;
      targetY = height * .46;
    }
    return `translate3d(${targetX - point.x * zoom}px,${targetY - point.y * zoom}px,0) scale(${zoom})`;
  }

  function starAt(target: EventTarget) {
    const button = (target as Element).closest<HTMLButtonElement>(".project-star:enabled");
    return button ? Number(button.dataset.index) : undefined;
  }

  const gaze = point && width ? (isDesktopSplit && selected ? -0.35 : point.x * 2 / width - 1) : 0;
  const selectedStatus = selected ? starStatus(selected) : "";
  const scaleInv = isDesktopSplit ? 1 / 2.15 : 1 / 1.75;

  return (
    <>
      <div ref={sky} className="night" aria-hidden="true">
        <div
          className={`sky-depth${advancing ? " advancing" : ""}${cameraMoving ? " moving" : ""}`}
          style={{ transform: camera("dust") }}
        >
          <Dust width={width} height={height} brightness={dustBrightness} paused={cameraMoving} />
          <i className="meteor" /><i className="meteor second" />
        </div>
      </div>
      <div
        className={`constellation${advancing ? " advancing" : ""}${selected ? " focused" : ""}${cameraMoving ? " moving" : ""}`}
        style={{ transform: camera("stars") }}
        onPointerOver={e => { if (!selected) setHover(starAt(e.target)); }}
        onPointerLeave={() => { if (!selected) setHover(undefined); }}
        onFocus={e => { if (!selected) setHover(starAt(e.target)); }}
        onBlur={() => { if (!selected) setHover(undefined); }}
        onClick={e => {
          if (selected) return;
          let i = starAt(e.target);
          if (i === undefined && e.currentTarget === e.target) {
            // Small stars in dense skies should still be easy to tap.
            const rect = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - rect.left) * width / rect.width;
            const y = (e.clientY - rect.top) * height / rect.height;
            let radius = 22;
            points.forEach((p, j) => {
              const distance = Math.hypot(p.x - x, p.y - y);
              if (distance < radius && !repos[j].decision) {
                i = j;
                radius = distance;
              }
            });
          }
          if (i === undefined) return;
          setHover(undefined);
          onPick(repos[i].nameWithOwner);
        }}
      >
        <Field repos={repos} points={points} width={width} login={login} />
        {point && (
          <svg className="threads" width="100%" height="100%" aria-hidden={!selected}>
            {related.map(item => {
              const id = item.repo.nameWithOwner;
              const active = hoveredCompanionId === id;
              return (
                <g key={id}>
                  <line
                    className={active ? "active" : undefined}
                    x1={point.x}
                    y1={point.y}
                    x2={item.point.x}
                    y2={item.point.y}
                  />
                  {selected && (
                    <line
                      className="thread-hit"
                      x1={point.x}
                      y1={point.y}
                      x2={item.point.x}
                      y2={item.point.y}
                      strokeWidth={16 * scaleInv}
                      onPointerEnter={e => {
                        onHoverCompanion?.(id);
                        setThreadTip({ id, name: item.repo.name, x: e.clientX, y: e.clientY });
                      }}
                      onPointerMove={e => {
                        setThreadTip({ id, name: item.repo.name, x: e.clientX, y: e.clientY });
                      }}
                      onPointerLeave={() => {
                        setThreadTip(prev => (prev?.id === id ? null : prev));
                        onHoverCompanion?.(undefined);
                      }}
                      onClick={e => {
                        e.stopPropagation();
                        setThreadTip(null);
                        onHoverCompanion?.(undefined);
                        onPick(id);
                      }}
                    />
                  )}
                </g>
              );
            })}
            <circle cx={point.x} cy={point.y} r={point.size / 2 + 6} fill="none" />
          </svg>
        )}
        {selected && point && (
          <>
            <i className="focus-burst" key={selected.nameWithOwner} style={{ left: point.x, top: point.y }} />
            <div
              className={`focus-star current ${selectedStatus}`}
              style={{
                left: point.x,
                top: point.y,
                width: Math.max(point.size, 10),
                height: Math.max(point.size, 10),
                "--angle": point.tilt + "deg",
                "--size": Math.max(point.size, 10) + "px",
              } as CSSProperties}
              aria-hidden="true"
            />
            {related.map(item => {
              const id = item.repo.nameWithOwner;
              const st = starStatus(item.repo);
              const isHovered = hoveredCompanionId === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`focus-star companion ${st}${isHovered ? " hovered" : ""}`}
                  aria-label={id}
                  style={{
                    left: item.point.x,
                    top: item.point.y,
                    width: Math.max(item.point.hit, 22),
                    height: Math.max(item.point.hit, 22),
                    "--angle": item.point.tilt + "deg",
                    "--size": Math.max(item.point.size, 8) + "px",
                    "--inv-scale": scaleInv,
                  } as CSSProperties}
                  onMouseEnter={() => onHoverCompanion?.(id)}
                  onMouseLeave={() => onHoverCompanion?.(undefined)}
                  onFocus={() => onHoverCompanion?.(id)}
                  onBlur={() => onHoverCompanion?.(undefined)}
                  onClick={e => {
                    e.stopPropagation();
                    onHoverCompanion?.(undefined);
                    onPick(id);
                  }}
                >
                  <span className="companion-tag">{item.repo.name}</span>
                </button>
              );
            })}
          </>
        )}
      </div>
      {selected && threadTip && (
        <span
          className="thread-tooltip"
          style={{
            left: Math.max(90, Math.min(width - 90, threadTip.x)),
            top: Math.max(54, threadTip.y - 16),
          }}
        >
          {threadTip.name}
        </span>
      )}
      {repo && point && !selected && (
        <span className="star-label" style={{ top: point.y + 25, left: Math.max(150, Math.min(width - 150, point.x)) }}>
          {repo.nameWithOwner} · {t("sky." + starStatus(repo))}
        </span>
      )}
      <Moon gaze={gaze} onPet={onPet} />
    </>
  );
}
