import { useCallback, useEffect, useRef, useState } from "react";
import { createEffects } from "../lib/effects";
import type { createMusic } from "../lib/music";
import { Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../i18n";
import { storage } from "../lib/db";

const tunes = {
  pick: ["C5", "D5", "E5", "G5", "A5", "C6"],
  keep: ["C5", "E5", "G5"],
  farewell: ["A4", "E4"],
  undo: ["G4", "C5"],
  done: ["G4", "C5", "E5", "G5"],
  pet: ["A4", "E5"],
  expand: ["G4", "C5"],
} as const;

export type Play = (event: keyof typeof tunes, slot?: number) => void;

const TAP_NOTES = ["D5", "E5", "G5"];
const KEY_NOTES = ["C5", "D5", "E5", "G5"];

export function useSound() {
  const { t } = useI18n();
  const context = useRef<AudioContext | null>(null);
  const effects = useRef<ReturnType<typeof createEffects> | null>(null);
  const music = useRef<ReturnType<typeof createMusic> | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [settings, setSettings] = useState(storage.getAudioSettings);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const lastExplicitSfx = useRef(0);
  const lastTickSfx = useRef(0);
  const tapStep = useRef(0);

  const unlock = useCallback(() => {
    if (typeof AudioContext === "undefined") return;
    const ctx = context.current ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    setUnlocked(true);
    return ctx;
  }, []);

  useEffect(() => {
    if (unlocked || (!settings.effects && !settings.ambient)) return;
    window.addEventListener("pointerdown", unlock, { capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [unlocked, settings.effects, settings.ambient, unlock]);

  const updateVolume = useCallback(() => {
    const cur = settingsRef.current;
    music.current?.volume(document.hidden || !cur.ambient ? 0 : cur.ambientVolume);
    effects.current?.volume(document.hidden || !cur.effects ? 0 : cur.effectsVolume);
  }, []);

  useEffect(() => {
    storage.setAudioSettings(settings);
    updateVolume();
    document.addEventListener("visibilitychange", updateVolume);
    return () => document.removeEventListener("visibilitychange", updateVolume);
  }, [settings, updateVolume]);

  const playMusic = settings.ambient && settings.ambientVolume > 0;
  useEffect(() => {
    const ctx = context.current;
    if (!unlocked || !playMusic || !ctx || music.current) return;
    let cancelled = false;
    // 首次点击优先加载卡片和响应手势，随后再加载钢琴与采样。
    const timer = window.setTimeout(() => {
      import("../lib/music").then(({ createMusic }) => {
        if (cancelled) return;
        music.current = createMusic(ctx);
        updateVolume();
      }).catch(error => console.error("背景音乐加载失败", error));
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [unlocked, playMusic, updateVolume]);

  useEffect(() => () => {
    music.current?.dispose();
    music.current = null;
    effects.current = null;
    void context.current?.close();
    context.current = null;
  }, []);

  // Close audio popover on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const triggerSfx = useCallback((note: string | number, delay = 0, duration = 0.16, velocity = 0.32) => {
    const cur = settingsRef.current;
    if (!cur.effects || !cur.effectsVolume || document.hidden) return;
    const ctx = unlock();
    if (!ctx) return;
    if (!effects.current) {
      effects.current = createEffects(ctx);
      effects.current.volume(cur.effectsVolume);
    }
    effects.current.play(note, delay, duration, velocity);
  }, [unlock]);

  const play: Play = useCallback((event, slot = 0) => {
    if (!settingsRef.current.effects || document.hidden) return;
    lastExplicitSfx.current = performance.now();
    const notes = event === "pick" ? [tunes.pick[slot % tunes.pick.length]] : tunes[event];
    const dur = event === "pet" ? 0.25 : 0.45;
    notes.forEach((n, i) => triggerSfx(n, i * 0.095, dur, 0.45));
  }, [triggerSfx]);

  // Global gentle acoustic feedback for every UI interaction and key press.
  useEffect(() => {
    if (typeof AudioContext === "undefined") return;

    const canFire = () => settingsRef.current.effects && !document.hidden;

    const onClick = (e: MouseEvent) => {
      if (!canFire()) return;
      const target = e.target as Element | null;
      if (!target) return;
      const interactive = target.closest("button:not(:disabled), a[href], summary, [role='button'], [role='radio']");
      if (!interactive) return;
      queueMicrotask(() => {
        if (!canFire() || performance.now() - lastExplicitSfx.current < 40) return;
        const note = TAP_NOTES[tapStep.current++ % TAP_NOTES.length];
        triggerSfx(note, 0, 0.12, 0.26);
      });
    };

    const onChange = (e: Event) => {
      if (!canFire()) return;
      const input = e.target as HTMLInputElement | null;
      if (!input) return;
      if (input.type === "checkbox" || input.type === "radio") {
        lastExplicitSfx.current = performance.now();
        if (input.checked) {
          triggerSfx("C5", 0, 0.1, 0.24);
          triggerSfx("E5", 0.055, 0.16, 0.28);
        } else {
          triggerSfx("D5", 0, 0.1, 0.22);
          triggerSfx("A4", 0.055, 0.14, 0.22);
        }
      }
    };

    const onInput = (e: Event) => {
      if (!canFire()) return;
      const input = e.target as HTMLInputElement | null;
      if (!input || input.type !== "range") return;
      const now = performance.now();
      if (now - lastTickSfx.current < 48) return;
      lastTickSfx.current = now;
      const min = Number(input.min || 0);
      const max = Number(input.max || 1);
      const ratio = max > min ? (Number(input.value) - min) / (max - min) : 0.5;
      const hz = 392 + Math.max(0, Math.min(1, ratio)) * 440;
      triggerSfx(hz, 0, 0.07, 0.18);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!canFire()) return;
      if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") return;
      const now = performance.now();
      if (e.repeat && now - lastTickSfx.current < 55) return;
      queueMicrotask(() => {
        if (!canFire() || performance.now() - lastExplicitSfx.current < 40) return;
        lastTickSfx.current = performance.now();
        const note = e.key === "Escape"
          ? "A4"
          : e.key === "Enter"
            ? "G5"
            : KEY_NOTES[tapStep.current++ % KEY_NOTES.length];
        triggerSfx(note, 0, 0.08, 0.18);
      });
    };

    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    document.addEventListener("input", onInput);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("change", onChange);
      document.removeEventListener("input", onInput);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [triggerSfx]);

  const anySoundOn =
    (settings.ambient && settings.ambientVolume > 0) ||
    (settings.effects && settings.effectsVolume > 0);

  const soundButton = typeof AudioContext !== "undefined" && (
    <div className="dust-control" ref={menuRef}>
      <button
        className={`tool${menuOpen ? " active" : ""}`}
        aria-label={t("topbar.audioTitle")}
        aria-expanded={menuOpen}
        title={t("topbar.audioTitle")}
        onClick={() => {
          unlock();
          setMenuOpen(v => !v);
        }}
      >
        {anySoundOn ? <Volume2 /> : <VolumeX />}
      </button>
      {menuOpen && (
        <div className="dust-popover audio-popover" role="group" aria-label={t("topbar.audioTitle")}>
          <div className="dust-popover-section">
            <label className="popover-toggle">
              <span>{t("topbar.audioAmbient")}</span>
              <input
                type="checkbox"
                checked={settings.ambient}
                onChange={e => {
                  unlock();
                  setSettings(s => ({ ...s, ambient: e.target.checked }));
                }}
              />
            </label>
            <div className={`volume-row${settings.ambient ? "" : " muted"}`}>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.ambientVolume}
                disabled={!settings.ambient}
                onChange={e => setSettings(s => ({ ...s, ambientVolume: Number(e.target.value) }))}
                aria-label={t("topbar.audioAmbientVolume")}
              />
              <span>{Math.round(settings.ambientVolume * 100)}%</span>
            </div>
          </div>
          <div className="dust-popover-section">
            <label className="popover-toggle">
              <span>{t("topbar.audioEffects")}</span>
              <input
                type="checkbox"
                checked={settings.effects}
                onChange={e => {
                  const enabled = e.target.checked;
                  unlock();
                  setSettings(s => ({ ...s, effects: enabled }));
                }}
              />
            </label>
            <div className={`volume-row${settings.effects ? "" : " muted"}`}>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.effectsVolume}
                disabled={!settings.effects}
                onChange={e => setSettings(s => ({ ...s, effectsVolume: Number(e.target.value) }))}
                aria-label={t("topbar.audioEffectsVolume")}
              />
              <span>{Math.round(settings.effectsVolume * 100)}%</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return { play, soundButton };
}
