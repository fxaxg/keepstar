import { memo, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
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

const Dust = memo(function Dust() {
  return (
    <svg className="dust" aria-hidden="true" width="100%" height="100%">
      {Array.from({ length: 680 }, (_, i) => {
        const [x, y] = coords("dust." + i);
        if (x > .23 && x < .77 && y > .16 && y < .59 && i % 5) return null;
        const size = i % 16 === 0 ? 6 + i % 7 : 1 + (i % 5) * .48;
        const style = { animationDelay: -i * .27 + "s", animationDuration: 3 + i % 6 + "s" };
        return <svg key={i} x={x * 100 + "%"} y={y * 100 + "%"} width={size} height={size}
          viewBox="0 0 10 10" fill={["#fff1cc", "#dbeeff", "#ffdba2", "#fff"][i % 4]}
          opacity={.25 + (i % 7) / 10} className={i % 4 ? "pinpoint" : "twinkle"} style={style}>
          {size > 5 ? <path d="M5 0Q5.4 4.55 10 5Q5.4 5.45 5 10Q4.6 5.45 0 5Q4.6 4.55 5 0" />
            : <circle cx="5" cy="5" r="5" />}
        </svg>;
      })}
    </svg>
  );
});


interface SkyProps {
  repos: RepoRecord[];
  selected?: RepoRecord;
  advancing?: boolean;
  login?: string | null;
  onPick: (id: string) => void;
  onPet: () => void;
}

interface FieldProps {
  repos: RepoRecord[];
  points: StarPoint[];
  login?: string | null;
}

// Pointer movement and camera animation only update the overlay, not all the stars.
const Field = memo(function Field({ repos, points, login }: FieldProps) {
  const { t } = useI18n();
  const now = new Date();
  const animatedEvery = Math.max(1, Math.ceil(points.length / 120));
  return points.map(({ x, y, size, hit, tilt }, i) => {
    const repo = repos[i];
    const status = starStatus(repo, now);
    const own = login?.toLowerCase() === repo.owner.toLowerCase();
    return <button key={repo.nameWithOwner} type="button" data-index={i}
      className={`project-star ${status} ${repo.decision ?? ""} ${i % animatedEvery === 0 ? "glint" : ""}`}
      disabled={!!repo.decision} aria-label={repo.nameWithOwner + " · " + t("sky." + status)}
      style={{ left: x, top: y, width: hit, height: hit, "--angle": tilt + "deg", "--size": size + "px",
        "--delay": -(i % 17) * .34 + "s", "--drift": (window.innerWidth / 2 - x) + "px" } as CSSProperties}>
      {(own || repo.prs.length > 0) && <i className={own ? "orbit own" : "orbit"} />}
    </button>;
  });
});

export function Sky({ repos, selected, advancing, login, onPick, onPet }: SkyProps) {
  const { t } = useI18n();
  const sky = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number>();
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = sky.current!;
    const measure = () => setBounds({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const { width, height } = bounds;
  const points = useMemo(() => layoutStars(repos.length, width, height), [repos.length, width, height]);
  const index = selected ? repos.indexOf(selected) : hover;
  const point = index != null && !repos[index]?.decision ? points[index] : undefined;
  const repo = point && index != null ? repos[index] : undefined;
  const related = useMemo(() => {
    if (!repo || !point) return [];
    const date = Date.parse(repo.starredAt);
    return points.filter((p, i) => p !== point && !repos[i].decision &&
      Math.abs(Date.parse(repos[i].starredAt) - date) <= 7 * 86400000)
      .sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y))
      .slice(0, 5);
  }, [point, repo, points, repos]);

  function camera(zoom: number) {
    if (!selected || !point) return "translate3d(0px,0px,0px) scale(1)";
    return `translate3d(${width * .5 - point.x * zoom}px,${height * .4 - point.y * zoom}px,0) scale(${zoom})`;
  }
  function starAt(target: EventTarget) {
    const button = (target as Element).closest<HTMLButtonElement>(".project-star:enabled");
    return button ? Number(button.dataset.index) : undefined;
  }
  const gaze = point ? point.x * 2 / width - 1 : 0;

  return (
    <>
      <div ref={sky} className="night" aria-hidden="true">
        <div className={advancing ? "sky-depth advancing" : "sky-depth"} style={{ transform: camera(1.35) }}>
          <Dust />
          <i className="meteor" /><i className="meteor second" />
        </div>
      </div>
      <div className={advancing ? "constellation advancing" : "constellation"} inert={!!selected}
        style={{ transform: camera(2.55) }}
        onPointerOver={e => setHover(starAt(e.target))} onPointerLeave={() => setHover(undefined)}
        onFocus={e => setHover(starAt(e.target))} onBlur={() => setHover(undefined)}
        onClick={e => {
          let i = starAt(e.target);
          if (i === undefined && e.currentTarget === e.target) {
            // Small stars in dense skies should still be easy to tap.
            const bounds = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - bounds.left) * width / bounds.width;
            const y = (e.clientY - bounds.top) * height / bounds.height;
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
        }}>
        <Field repos={repos} points={points} login={login} />
        {point && (
          <svg className="threads" width="100%" height="100%" aria-hidden="true">
            {related.map(p => <line key={p.x} x1={point.x} y1={point.y} x2={p.x} y2={p.y} />)}
            <circle cx={point.x} cy={point.y} r={point.size / 2 + 6} fill="none" />
          </svg>
        )}
        {selected && point && <i className="focus-burst" key={selected.nameWithOwner}
          style={{ left: point.x, top: point.y }} />}
      </div>
      {repo && point && !selected && (
        <span className="star-label" style={{ top: point.y + 25, left: Math.max(150, Math.min(width - 150, point.x)) }}>
          {repo.nameWithOwner} · {t("sky." + starStatus(repo))}
        </span>
      )}
      <Moon gaze={gaze} onPet={onPet} />
    </>
  );
}
