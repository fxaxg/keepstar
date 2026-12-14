import * as Tone from "tone";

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

export function createMusic(context: AudioContext) {
  Tone.setContext(context);
  const gain = new Tone.Gain(0).toDestination();
  const reverb = new Tone.Reverb({ decay: 7.2, preDelay: 0.06, wet: 0.52 }).connect(gain);
  const delay = new Tone.FeedbackDelay({ delayTime: 0.52, feedback: 0.24, wet: 0.18 }).connect(reverb);
  const filter = new Tone.Filter({ frequency: 2600, type: "lowpass", rolloff: -12 }).connect(delay);
  const pad = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "sine" },
    envelope: { attack: 3.4, decay: 1.2, sustain: 0.65, release: 4.8 },
    volume: -27,
  }).connect(reverb);
  const piano = new Tone.Sampler({
    urls: {
      C3: "C3.mp3",
      "F#3": "Fs3.mp3",
      C4: "C4.mp3",
      "F#4": "Fs4.mp3",
    },
    baseUrl: "/audio/piano/",
    release: 2.8,
    volume: -4,
    onload: () => {
      if (disposed) return;
      ready = true;
      schedulePhrase();
      // 开头的旋律只用中低音，较高音区就绪后再加入采样器。
      for (const [note, file] of [["C5", "C5"], ["F#5", "Fs5"], ["C6", "C6"]] as const) {
        Tone.ToneAudioBuffer.fromUrl("/audio/piano/" + file + ".mp3").then(buffer => {
          if (disposed) buffer.dispose();
          else piano.add(note, buffer);
        }).catch(() => { /* 缺少采样时沿用邻近音高。 */ });
      }
    },
  }).connect(filter);

  let ready = false;
  let audible = false;
  let disposed = false;
  let phraseIdx = 0;
  let phraseTimer = 0;

  const schedulePhrase = () => {
    phraseTimer = 0;
    if (disposed || !audible || !ready) return;
    const phrase = PHRASES[phraseIdx % PHRASES.length];
    if (!document.hidden && Tone.getContext().state === "running") {
      const baseTime = Tone.now() + 0.12;
      // Subtle warm pad bed underneath the real piano
      pad.triggerAttackRelease(phrase.pad, phrase.length * 0.72, baseTime, 0.45);

      for (const ev of phrase.events) {
        const humanize = (Math.random() - 0.5) * 0.06;
        const tAt = Math.max(baseTime, baseTime + ev.time + humanize);
        const vel = Math.max(0.16, Math.min(0.5, ev.velocity + (Math.random() - 0.5) * 0.05));
        piano.triggerAttackRelease(ev.notes, ev.duration, tAt, vel);
      }

      // Occasional delicate high-register sparkle note near the end of a phrase
      if (Math.random() < 0.55) {
        const sparkle = SPARKLE_NOTES[Math.floor(Math.random() * SPARKLE_NOTES.length)];
        piano.triggerAttackRelease(sparkle, 4.2, baseTime + phrase.length - 2.6, 0.18);
      }
    }

    phraseIdx = (phraseIdx + (Math.random() < 0.22 ? 2 : 1)) % PHRASES.length;
    phraseTimer = window.setTimeout(schedulePhrase, (phrase.length + 0.6 + Math.random() * 1.4) * 1000);
  };

  return {
    volume(value: number) {
      audible = value > 0;
      gain.gain.rampTo(value, 0.35);
      if (audible && ready && !phraseTimer) schedulePhrase();
    },
    dispose() {
      disposed = true;
      clearTimeout(phraseTimer);
      piano.dispose();
      pad.dispose();
      filter.dispose();
      delay.dispose();
      reverb.dispose();
      gain.dispose();
    },
  };
}
