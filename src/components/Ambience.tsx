import { useEffect, useRef, useState } from "react";
import { AudioLines, Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../i18n";

const tunes = {
  pick: [523, 587, 659, 784, 880, 1047],
  keep: [659, 784, 988], farewell: [523, 392], undo: [392, 523],
  done: [392, 523, 659, 784], pet: [440, 659], expand: [392, 523],
};
export type Play = (event: keyof typeof tunes, slot?: number) => void;

function note(ctx: AudioContext, hz: number, delay = 0, ambient = false, pet = false) {
  const tone = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;
  const end = start + (ambient ? 5 : pet ? .45 : 1.25);
  tone.frequency.value = hz;
  if (pet) {
    tone.frequency.setValueAtTime(hz, start);
    tone.frequency.exponentialRampToValueAtTime(hz * .72, end);
  }
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(ambient ? .022 : .046, start + (ambient ? .28 : .026));
  gain.gain.exponentialRampToValueAtTime(.0001, end);
  tone.connect(gain).connect(ctx.destination);
  tone.start(start);
  tone.stop(end);
}

export function useSound() {
  const { t } = useI18n();
  const audio = useRef<AudioContext | null>(null);
  const [effects, setEffects] = useState(false);
  const [ambient, setAmbient] = useState(false);
  useEffect(() => () => { void audio.current?.close(); audio.current = null; }, []);
  useEffect(() => {
    if (!ambient) return;
    let n = 0;
    const melody = [392, 587, 494, 440, 294, 392, 659, 587];
    const chime = () => {
      if (audio.current && !document.hidden) note(audio.current, melody[n++ % melody.length], 0, true);
    };
    chime();
    const timer = window.setInterval(chime, 3200);
    return () => clearInterval(timer);
  }, [ambient]);

  function start() {
    const ctx = audio.current ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }

  const play: Play = (event, slot = 0) => {
    if (!effects || document.hidden) return;
    const ctx = start();
    const notes = event === "pick" ? [tunes.pick[slot % tunes.pick.length]] : tunes[event];
    notes.forEach((hz, i) => note(ctx, hz, i * .105, false, event === "pet"));
  };
  const label = t(effects ? "sky.mute" : "sky.sound");
  const soundButton = typeof AudioContext !== "undefined" && (
    <button className="tool" aria-label={label} aria-pressed={effects} title={label}
      onClick={() => { if (!effects) note(start(), 659); setEffects(!effects); }}>
      {effects ? <Volume2 /> : <VolumeX />}
    </button>
  );
  const ambienceButton = typeof AudioContext !== "undefined" && (
    <button className="ambient-toggle" aria-pressed={ambient} aria-label={t(ambient ? "landing.soundOn" : "landing.soundOff")}
      onClick={() => { if (!ambient) start(); setAmbient(!ambient); }}>
      <AudioLines size={17} />{t(ambient ? "landing.soundOn" : "landing.soundOff")}
    </button>
  );
  return { play, soundButton, ambienceButton };
}
