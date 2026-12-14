import { useCallback, useEffect, useRef, useState } from "react";
import { createEffects } from "../lib/effects";
import type { createMusic } from "../lib/music";
import { Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../i18n";
import { storage } from "../lib/db";

export type SoundEvent =
  | "pick"
  | "keep"
  | "farewell"
  | "undo"
  | "done"
  | "pet"
  | "expand"
  | "close"
  | "sync";

export type Play = (event: SoundEvent, slot?: number) => void;

const PICK_SCALE = [
  { root: "C5", halo: "G5" },
  { root: "D5", halo: "A5" },
  { root: "E5", halo: "B5" },
  { root: "G5", halo: "D6" },
  { root: "A5", halo: "E6" },
  { root: "C6", halo: "G6" },
] as const;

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

  const getEffects = useCallback(() => {
    const cur = settingsRef.current;
    if (!cur.effects || !cur.effectsVolume || document.hidden) return null;
    const ctx = unlock();
    if (!ctx) return null;
    if (!effects.current) {
      effects.current = createEffects(ctx);
      effects.current.volume(cur.effectsVolume);
    }
    return effects.current;
  }, [unlock]);

  const triggerTap = useCallback((note: string | number, delay = 0, duration = 0.11, velocity = 0.22) => {
    getEffects()?.softTap(note, { delay, duration, velocity });
  }, [getEffects]);

  const play: Play = useCallback((event, slot = 0) => {
    const fx = getEffects();
    if (!fx) return;
    lastExplicitSfx.current = performance.now();

    switch (event) {
      case "pick": {
        const idx = ((slot % PICK_SCALE.length) + PICK_SCALE.length) % PICK_SCALE.length;
        const { root, halo } = PICK_SCALE[idx];
        const pan = ((idx % 5) - 2) * 0.14;
        // Stellarium 风格空灵星钟：主星体 + 延迟微弱高五度星辉
        fx.chime(root, { delay: 0, duration: 1.85, velocity: 0.48, pan });
        fx.chime(halo, { delay: 0.08, duration: 1.65, velocity: 0.18, pan: -pan * 0.6 });
        break;
      }
      case "keep": {
        // 温暖上行的星光琶音，轻轻珍藏回星空
        fx.pluck("C5", { delay: 0, duration: 0.9, velocity: 0.36, pan: -0.18 });
        fx.pluck("E5", { delay: 0.075, duration: 1.0, velocity: 0.4, pan: 0 });
        fx.chime("G5", { delay: 0.15, duration: 1.55, velocity: 0.44, pan: 0.18 });
        fx.chime("B5", { delay: 0.23, duration: 1.4, velocity: 0.16, pan: 0.28 });
        break;
      }
      case "farewell": {
        // 克制释怀的缓降星尘，不刺耳、留有余韵
        fx.pluck("E5", { delay: 0, duration: 0.95, velocity: 0.34, pan: 0.14 });
        fx.chime("B4", { delay: 0.11, duration: 1.55, velocity: 0.36, pan: -0.12 });
        fx.chime("G4", { delay: 0.24, duration: 1.75, velocity: 0.24, pan: -0.22 });
        break;
      }
      case "expand": {
        // 轻盈翻开记忆的空气感双音
        fx.pluck("G4", { delay: 0, duration: 0.75, velocity: 0.3, pan: -0.1 });
        fx.chime("D5", { delay: 0.065, duration: 1.25, velocity: 0.34, pan: 0.12 });
        break;
      }
      case "close": {
        // 退回全景星海的柔缓回落
        fx.pluck("E5", { delay: 0, duration: 0.7, velocity: 0.24, pan: 0.08 });
        fx.chime("C5", { delay: 0.07, duration: 1.2, velocity: 0.24, pan: -0.08 });
        break;
      }
      case "undo": {
        // 清脆轻柔的回溯回弹
        fx.pluck("D5", { delay: 0, duration: 0.55, velocity: 0.3, pan: 0.12 });
        fx.pluck("G4", { delay: 0.065, duration: 0.65, velocity: 0.28, pan: 0 });
        fx.chime("C5", { delay: 0.13, duration: 1.25, velocity: 0.36, pan: -0.12 });
        break;
      }
      case "done": {
        // 巡礼完成：Cmaj9 星空和弦缓缓绽放
        const chord = ["C5", "E5", "G5", "B5", "D6"];
        chord.forEach((n, i) => {
          fx.chime(n, {
            delay: i * 0.11,
            duration: 2.2,
            velocity: i === chord.length - 1 ? 0.34 : 0.42,
            pan: (i - 2) * 0.15,
          });
        });
        break;
      }
      case "sync": {
        // 星海同步完成：轻盈的微光点亮
        fx.chime("G5", { delay: 0, duration: 1.5, velocity: 0.3, pan: -0.16 });
        fx.chime("C6", { delay: 0.09, duration: 1.7, velocity: 0.32, pan: 0.16 });
        fx.chime("E6", { delay: 0.18, duration: 1.8, velocity: 0.2, pan: 0 });
        break;
      }
      case "pet": {
        // 摸摸小猫：温暖俏皮的微滑音回应
        fx.purr("A4", "E5", 0, 0.38);
        fx.chime("A5", { delay: 0.12, duration: 0.9, velocity: 0.22 });
        break;
      }
    }
  }, [getEffects]);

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
        triggerTap(note, 0, 0.11, 0.22);
      });
    };

    const onChange = (e: Event) => {
      if (!canFire()) return;
      const input = e.target as HTMLInputElement | null;
      if (!input) return;
      if (input.type === "checkbox" || input.type === "radio") {
        lastExplicitSfx.current = performance.now();
        if (input.checked) {
          triggerTap("C5", 0, 0.09, 0.2);
          triggerTap("E5", 0.055, 0.14, 0.24);
        } else {
          triggerTap("D5", 0, 0.09, 0.18);
          triggerTap("A4", 0.055, 0.13, 0.18);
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
      triggerTap(hz, 0, 0.065, 0.16);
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
        triggerTap(note, 0, 0.075, 0.15);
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
  }, [triggerTap]);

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
