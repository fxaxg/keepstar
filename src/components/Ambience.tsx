import { useCallback, useEffect, useRef, useState } from "react";
import * as Tone from "tone";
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

interface NoteEvent {
  time: number; // seconds from phrase start
  notes: string[];
  duration: number;
  velocity: number;
}

interface Phrase {
  length: number; // total seconds including breathing space
  pad: string[];
  events: NoteEvent[];
}

// Four gentle, C418-inspired piano phrases in C major / F Lydian with breathing room.
const PHRASES: Phrase[] = [
  {
    length: 13.5,
    pad: ["C3", "G3", "B3"],
    events: [
      { time: 0.0, notes: ["C3", "G3"], duration: 4.5, velocity: 0.28 },
      { time: 0.55, notes: ["E4"], duration: 3.2, velocity: 0.36 },
      { time: 2.1, notes: ["G4"], duration: 3.4, velocity: 0.34 },
      { time: 3.8, notes: ["B4"], duration: 4.0, velocity: 0.38 },
      { time: 5.6, notes: ["F3", "C4"], duration: 4.8, velocity: 0.27 },
      { time: 6.2, notes: ["A4"], duration: 3.6, velocity: 0.35 },
      { time: 8.1, notes: ["G4"], duration: 3.2, velocity: 0.32 },
      { time: 9.8, notes: ["E4"], duration: 4.2, velocity: 0.3 },
    ],
  },
  {
    length: 14.0,
    pad: ["A2", "E3", "B3"],
    events: [
      { time: 0.0, notes: ["A2", "E3"], duration: 4.8, velocity: 0.27 },
      { time: 0.7, notes: ["C4", "B4"], duration: 3.6, velocity: 0.34 },
      { time: 2.6, notes: ["C5"], duration: 3.4, velocity: 0.38 },
      { time: 4.3, notes: ["G4"], duration: 3.8, velocity: 0.33 },
      { time: 6.2, notes: ["F3", "A3"], duration: 4.8, velocity: 0.26 },
      { time: 6.9, notes: ["E4"], duration: 3.5, velocity: 0.34 },
      { time: 8.8, notes: ["D4"], duration: 3.8, velocity: 0.31 },
      { time: 10.6, notes: ["C4"], duration: 4.5, velocity: 0.28 },
    ],
  },
  {
    length: 13.8,
    pad: ["F3", "C4", "E4"],
    events: [
      { time: 0.0, notes: ["F3", "C4"], duration: 4.6, velocity: 0.27 },
      { time: 0.8, notes: ["E4", "A4"], duration: 3.5, velocity: 0.34 },
      { time: 2.7, notes: ["G4"], duration: 3.2, velocity: 0.35 },
      { time: 4.2, notes: ["C5"], duration: 4.2, velocity: 0.37 },
      { time: 6.1, notes: ["G2", "D3", "B3"], duration: 5.0, velocity: 0.26 },
      { time: 7.0, notes: ["D5"], duration: 3.6, velocity: 0.34 },
      { time: 8.9, notes: ["B4"], duration: 3.4, velocity: 0.31 },
      { time: 10.4, notes: ["G4"], duration: 4.4, velocity: 0.29 },
    ],
  },
  {
    length: 14.4,
    pad: ["D3", "A3", "C4"],
    events: [
      { time: 0.0, notes: ["D3", "A3"], duration: 4.6, velocity: 0.27 },
      { time: 0.65, notes: ["F4"], duration: 3.4, velocity: 0.34 },
      { time: 2.4, notes: ["E4"], duration: 3.2, velocity: 0.33 },
      { time: 4.1, notes: ["G4"], duration: 4.0, velocity: 0.36 },
      { time: 6.0, notes: ["C3", "G3"], duration: 5.4, velocity: 0.28 },
      { time: 6.8, notes: ["E4", "C5"], duration: 4.2, velocity: 0.35 },
      { time: 9.0, notes: ["D5"], duration: 3.4, velocity: 0.32 },
      { time: 10.7, notes: ["C5"], duration: 4.8, velocity: 0.3 },
    ],
  },
];

const SPARKLE_NOTES = ["G5", "A5", "B5", "C6"];
const TAP_NOTES = ["D5", "E5", "G5"];
const KEY_NOTES = ["C5", "D5", "E5", "G5"];

interface ToneEngine {
  piano: Tone.Sampler;
  pad: Tone.PolySynth;
  sfxSynth: Tone.PolySynth;
  musicGain: Tone.Gain;
  sfxGain: Tone.Gain;
  musicReverb: Tone.Reverb;
  musicDelay: Tone.FeedbackDelay;
  musicFilter: Tone.Filter;
  sfxReverb: Tone.Reverb;
  loaded: boolean;
  onLoaded: Array<() => void>;
}

export function useSound() {
  const { t } = useI18n();
  const engineRef = useRef<ToneEngine | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [settings, setSettings] = useState(storage.getAudioSettings);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [samplesReady, setSamplesReady] = useState(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const lastExplicitSfx = useRef(0);
  const lastTickSfx = useRef(0);
  const tapStep = useRef(0);

  const ensureEngine = useCallback((): ToneEngine | null => {
    if (typeof AudioContext === "undefined") return null;
    if (!engineRef.current) {
      const cur = settingsRef.current;
      const musicGain = new Tone.Gain(document.hidden || !cur.ambient ? 0 : cur.ambientVolume).toDestination();
      const sfxGain = new Tone.Gain(document.hidden || !cur.effects ? 0 : cur.effectsVolume).toDestination();

      const musicReverb = new Tone.Reverb({ decay: 7.2, preDelay: 0.06, wet: 0.52 }).connect(musicGain);
      const musicDelay = new Tone.FeedbackDelay({ delayTime: 0.52, feedback: 0.24, wet: 0.18 }).connect(musicReverb);
      const musicFilter = new Tone.Filter({ frequency: 2600, type: "lowpass", rolloff: -12 }).connect(musicDelay);

      const sfxReverb = new Tone.Reverb({ decay: 1.5, preDelay: 0.01, wet: 0.22 }).connect(sfxGain);

      const engine: ToneEngine = {
        piano: null as unknown as Tone.Sampler,
        pad: new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: "sine" },
          envelope: { attack: 3.4, decay: 1.2, sustain: 0.65, release: 4.8 },
          volume: -27,
        }).connect(musicReverb),
        sfxSynth: new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: "sine" },
          envelope: { attack: 0.014, decay: 0.14, sustain: 0.02, release: 0.55 },
          volume: -14,
        }).connect(sfxReverb),
        musicGain,
        sfxGain,
        musicReverb,
        musicDelay,
        musicFilter,
        sfxReverb,
        loaded: false,
        onLoaded: [],
      };

      engine.piano = new Tone.Sampler({
        urls: {
          C3: "C3.mp3",
          "F#3": "Fs3.mp3",
          C4: "C4.mp3",
          "F#4": "Fs4.mp3",
          C5: "C5.mp3",
          "F#5": "Fs5.mp3",
          C6: "C6.mp3",
        },
        baseUrl: "/audio/piano/",
        release: 2.8,
        volume: -4,
        onload: () => {
          engine.loaded = true;
          setSamplesReady(true);
          engine.onLoaded.splice(0).forEach(fn => fn());
        },
      }).connect(musicFilter);

      engineRef.current = engine;
    }
    if (Tone.getContext().state !== "running") {
      void Tone.start();
    }
    return engineRef.current;
  }, []);

  // Persist audio settings and smoothly ramp independent music/SFX gains.
  useEffect(() => {
    storage.setAudioSettings(settings);
    const eng = engineRef.current;
    if (!eng) return;
    const mTarget = document.hidden || !settings.ambient ? 0 : settings.ambientVolume;
    const sTarget = document.hidden || !settings.effects ? 0 : settings.effectsVolume;
    eng.musicGain.gain.rampTo(mTarget, 0.35);
    eng.sfxGain.gain.rampTo(sTarget, 0.1);
  }, [settings]);

  // Unlock audio on first user gesture so default-on piano ambience fades in smoothly.
  useEffect(() => {
    if (unlocked || typeof AudioContext === "undefined") return;
    const wake = () => {
      ensureEngine();
      setUnlocked(true);
    };
    window.addEventListener("pointerdown", wake, { once: true, capture: true });
    window.addEventListener("keydown", wake, { once: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", wake, { capture: true });
      window.removeEventListener("keydown", wake, { capture: true });
    };
  }, [unlocked, ensureEngine]);

  // Fade gently when switching browser tabs.
  useEffect(() => {
    const onVis = () => {
      const eng = engineRef.current;
      if (!eng) return;
      const cur = settingsRef.current;
      eng.musicGain.gain.rampTo(document.hidden || !cur.ambient ? 0 : cur.ambientVolume, 0.35);
      eng.sfxGain.gain.rampTo(document.hidden || !cur.effects ? 0 : cur.effectsVolume, 0.15);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Schedule warm Salamander Grand Piano phrases + airy deep-space pad.
  useEffect(() => {
    if (!unlocked || !settings.ambient || !samplesReady) return;
    const eng = ensureEngine();
    if (!eng || !eng.loaded) return;

    let disposed = false;
    let phraseIdx = 0;
    let phraseTimer = 0;

    const schedulePhrase = () => {
      if (disposed) return;
      const phrase = PHRASES[phraseIdx % PHRASES.length];
      if (!document.hidden && Tone.getContext().state === "running") {
        const baseTime = Tone.now() + 0.12;
        // Subtle warm pad bed underneath the real piano
        eng.pad.triggerAttackRelease(phrase.pad, phrase.length * 0.72, baseTime, 0.45);

        for (const ev of phrase.events) {
          const humanize = (Math.random() - 0.5) * 0.06;
          const tAt = Math.max(baseTime, baseTime + ev.time + humanize);
          const vel = Math.max(0.16, Math.min(0.5, ev.velocity + (Math.random() - 0.5) * 0.05));
          eng.piano.triggerAttackRelease(ev.notes, ev.duration, tAt, vel);
        }

        // Occasional delicate high-register sparkle note near the end of a phrase
        if (Math.random() < 0.55) {
          const sparkle = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
          eng.piano.triggerAttackRelease(sparkle, 4.2, baseTime + phrase.length - 2.6, 0.18);
        }
      }

      phraseIdx = (phraseIdx + (Math.random() < 0.22 ? 2 : 1)) % PHRASES.length;
      phraseTimer = window.setTimeout(schedulePhrase, (phrase.length + 0.6 + Math.random() * 1.4) * 1000);
    };

    schedulePhrase();
    return () => {
      disposed = true;
      clearTimeout(phraseTimer);
      eng.pad.releaseAll();
    };
  }, [unlocked, settings.ambient, samplesReady, ensureEngine]);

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

  // Dispose Tone nodes on unmount.
  useEffect(() => () => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.piano.dispose();
    eng.pad.dispose();
    eng.sfxSynth.dispose();
    eng.musicFilter.dispose();
    eng.musicDelay.dispose();
    eng.musicReverb.dispose();
    eng.sfxReverb.dispose();
    eng.musicGain.dispose();
    eng.sfxGain.dispose();
    engineRef.current = null;
  }, []);

  const triggerSfx = useCallback((note: string | number, delay = 0, duration = 0.16, velocity = 0.32) => {
    const eng = ensureEngine();
    if (!eng) return;
    const tAt = Tone.now() + delay;
    eng.sfxSynth.triggerAttackRelease(note, duration, tAt, velocity);
  }, [ensureEngine]);

  const play: Play = useCallback((event, slot = 0) => {
    if (!settingsRef.current.effects || document.hidden) return;
    const eng = ensureEngine();
    if (!eng) return;
    setUnlocked(true);
    lastExplicitSfx.current = performance.now();
    const notes = event === "pick" ? [tunes.pick[slot % tunes.pick.length]] : tunes[event];
    const dur = event === "pet" ? 0.25 : 0.45;
    notes.forEach((n, i) => triggerSfx(n, i * 0.095, dur, 0.45));
  }, [ensureEngine, triggerSfx]);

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
          ensureEngine();
          setUnlocked(true);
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
                  ensureEngine();
                  setUnlocked(true);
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
                  ensureEngine();
                  setUnlocked(true);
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
