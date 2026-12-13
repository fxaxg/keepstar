import { useId } from "react";

const STAR_PATH =
  "M32 5.4c1.9 0 3.6 1.1 4.4 2.8l5.1 10.6c.4.8 1.2 1.4 2.1 1.5l11.6 1.6c1.9.3 3.4 1.6 4 3.4.6 1.8.1 3.8-1.3 5.1l-8.4 8.1c-.7.6-1 1.6-.8 2.5l2 11.5c.3 1.9-.5 3.8-2 4.9-1.5 1.1-3.6 1.3-5.3.4L33.2 52.3c-.8-.4-1.8-.4-2.6 0l-10.3 5.5c-1.7.9-3.8.7-5.3-.4-1.5-1.1-2.3-3-2-4.9l2-11.5c.2-.9-.1-1.9-.8-2.5L5.8 30.4c-1.4-1.3-1.9-3.3-1.3-5.1.6-1.8 2.1-3.1 4-3.4l11.6-1.6c.9-.1 1.7-.7 2.1-1.5l5.1-10.6C28.4 6.5 30.1 5.4 32 5.4z";

const STAR_PALETTE = {
  active: { light: "#ffffff", mid: "#9eeeff", edge: "#3e97e6", stroke: "#d8f8ff", glow: "#9eeeff" },
  quiet: { light: "#fffef2", mid: "#ffe36e", edge: "#e68e24", stroke: "#fff6cc", glow: "#ffda89" },
  archived: { light: "#ffffff", mid: "#dfc2ff", edge: "#8b5de0", stroke: "#f1e3ff", glow: "#d8bbff" },
  unknown: { light: "#ffffff", mid: "#f7f1de", edge: "#b6ab92", stroke: "#ffffff", glow: "#fdfaea" },
} as const;

export type StarTone = keyof typeof STAR_PALETTE;
export type StarVariant = "plain" | "own" | "pr" | "kept";

export function StarGlyph({
  tone,
  variant = "plain",
  className = "guide-star-glyph",
}: {
  tone: StarTone;
  variant?: StarVariant;
  className?: string;
}) {
  const uid = useId();
  const c = STAR_PALETTE[tone];
  const gradId = `sg-${uid}`;
  const glowId = `gl-${uid}`;
  const opacity = variant === "kept" ? 0.46 : 1;

  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 88 72">
        <defs>
          <radialGradient id={gradId} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor={c.light} />
            <stop offset="38%" stopColor={c.mid} />
            <stop offset="100%" stopColor={c.edge} />
          </radialGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={c.glow} stopOpacity="0.65" />
            <stop offset="60%" stopColor={c.glow} stopOpacity="0.18" />
            <stop offset="100%" stopColor={c.glow} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="44" cy="36" r="24" fill={`url(#${glowId})`} opacity={opacity} />
        {variant === "own" && (
          <g opacity="0.92">
            <path
              d="M44 8 L45.5 34.5 L72 36 L45.5 37.5 L44 64 L42.5 37.5 L16 36 L42.5 34.5 Z"
              fill="#fff3cf"
              opacity="0.42"
            />
            <ellipse
              cx="44"
              cy="36"
              rx="35"
              ry="12"
              transform="rotate(-18 44 36)"
              fill="none"
              stroke="#ffe7ab"
              strokeWidth="4.2"
              strokeOpacity="0.28"
            />
            <ellipse
              cx="44"
              cy="36"
              rx="35"
              ry="12"
              transform="rotate(-18 44 36)"
              fill="none"
              stroke="#fff4cf"
              strokeWidth="1.6"
              strokeOpacity="0.92"
            />
          </g>
        )}
        {variant === "pr" && (
          <g opacity="0.9">
            <ellipse
              cx="44"
              cy="36"
              rx="33"
              ry="12"
              transform="rotate(16 44 36)"
              fill="none"
              stroke="#b8ecff"
              strokeWidth="1.8"
              strokeDasharray="3.2 4.6"
              strokeLinecap="round"
            />
            <circle cx="72" cy="44" r="3.4" fill="#fff9e2" />
            <circle cx="72" cy="44" r="6.8" fill="#fff3c4" opacity="0.38" />
          </g>
        )}
        <g transform="translate(21 13) scale(0.72)" opacity={opacity}>
          <path d={STAR_PATH} fill={`url(#${gradId})`} stroke={c.stroke} strokeOpacity="0.62" strokeWidth="1.3" />
        </g>
      </svg>
    </span>
  );
}
