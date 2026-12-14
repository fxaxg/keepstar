import { useEffect, useRef } from "react";

function warmCard() {
  void import("./MemoryCard").catch(() => {});
}

export function HeroStar({ label, onPick }: { label: string; onPick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    import("../lib/sky3d/hero").then(({ mountStar }) => {
      if (!cancelled) dispose = mountStar(canvas);
    }).catch(error => console.error("标题星星加载失败", error));
    return () => { cancelled = true; dispose?.(); };
  }, []);

  return (
    <button type="button" className="hero-star" aria-label={label}
      onFocus={warmCard} onPointerEnter={warmCard} onClick={onPick}>
      <canvas ref={ref} aria-hidden="true" />
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path fill="#ffda61" d="M42 13Q50 -1 58 13L68 30 88 33Q102 36 91 48L77 62 80 82Q82 96 69 89L50 80 31 89Q18 96 20 82L23 62 9 48Q-2 36 12 33L32 30Z"/>
        <g fill="#522520"><ellipse cx="40" cy="49" rx="3" ry="5"/><ellipse cx="60" cy="49" rx="3" ry="5"/></g>
        <path d="M46 53Q50 58 54 53" stroke="#522520" fill="none" strokeWidth="2" strokeLinecap="round"/>
      </svg>
    </button>
  );
}
