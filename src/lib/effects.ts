// 深空星象馆风格交互音效引擎（纯 Web Audio API，与 C 大调 / F Lydian 背景钢琴同调）。
const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function noteToHz(note: string | number): number {
  if (typeof note === "number") return note;
  const match = /^([A-G])(#|b)?(\d)$/.exec(note);
  if (!match) return 440;
  const base = NOTE_SEMITONES[match[1]] ?? 0;
  const acc = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  const octave = Number(match[3]);
  return 440 * 2 ** ((base + acc - 9) / 12 + octave - 4);
}

function buildImpulse(
  context: AudioContext,
  durationSec: number,
  decayRate: number,
  preDelaySec: number,
  damping: number
): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.ceil(rate * durationSec);
  const preDelaySamples = Math.floor(preDelaySec * rate);
  const buffer = context.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / rate;
      const white = Math.random() * 2 - 1;
      // 简单一阶低通让混响尾音随时间变暗、柔和，模拟深空穹顶空气吸收。
      lp = lp * damping + white * (1 - damping);
      const env = Math.exp(-decayRate * t) * Math.min(1, (i - preDelaySamples) / (rate * 0.018));
      data[i] = lp * env;
    }
  }
  return buffer;
}

export interface PlayOptions {
  delay?: number;
  duration?: number;
  velocity?: number;
  pan?: number;
}

export function createEffects(context: AudioContext) {
  const master = context.createGain();
  master.connect(context.destination);

  // 轻柔高频限制，避免叠加泛音刺耳。
  const masterTone = context.createBiquadFilter();
  masterTone.type = "lowpass";
  masterTone.frequency.value = 6800;
  masterTone.Q.value = 0.5;
  masterTone.connect(master);

  // 1) 短混响总线：用于普通按钮、滑块、按键轻触，干脆不拖尾。
  const uiInput = context.createGain();
  const uiDry = context.createGain();
  const uiWet = context.createGain();
  uiDry.gain.value = 0.86;
  uiWet.gain.value = 0.24;

  const shortReverb = context.createConvolver();
  shortReverb.buffer = buildImpulse(context, 1.15, 6.2, 0.008, 0.55);

  uiInput.connect(uiDry).connect(masterTone);
  uiInput.connect(shortReverb).connect(uiWet).connect(masterTone);

  // 2) 深空长混响总线（Stellarium 空灵穹顶）：用于点星、留存、道别、星空流转。
  const spaceInput = context.createGain();
  const spaceDry = context.createGain();
  const spaceWet = context.createGain();
  spaceDry.gain.value = 0.58;
  spaceWet.gain.value = 0.88;

  const hallReverb = context.createConvolver();
  hallReverb.buffer = buildImpulse(context, 4.2, 1.85, 0.028, 0.72);

  // 极轻柔的立体声回声送入混响，增强星际空间感。
  const echoDelay = context.createDelay(1.0);
  echoDelay.delayTime.value = 0.34;
  const echoFilter = context.createBiquadFilter();
  echoFilter.type = "lowpass";
  echoFilter.frequency.value = 2200;
  const echoGain = context.createGain();
  echoGain.gain.value = 0.22;

  spaceInput.connect(spaceDry).connect(masterTone);
  spaceInput.connect(hallReverb).connect(spaceWet).connect(masterTone);
  spaceInput.connect(echoDelay).connect(echoFilter).connect(echoGain).connect(hallReverb);

  function routeTarget(target: AudioNode, pan = 0): AudioNode {
    if (typeof context.createStereoPanner === "function" && Math.abs(pan) > 0.01) {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      panner.connect(target);
      return panner;
    }
    return target;
  }

  return {
    volume(value: number) {
      master.gain.setTargetAtTime(value, context.currentTime, 0.04);
    },

    /**
     * Stellarium 风格空灵星辰钟铃：
     * 双微失谐正弦基频 + 水晶八度/五度柔泛音 + 长深空混响。
     */
    chime(note: string | number, opts: PlayOptions = {}) {
      const { delay = 0, duration = 1.6, velocity = 0.42, pan = 0 } = opts;
      const t = context.currentTime + delay;
      const hz = noteToHz(note);
      const peak = velocity * 0.22;
      const dest = routeTarget(spaceInput, pan);

      // 主星体：双微失谐正弦（±3 cents），产生极细微的星光呼吸拍频
      for (const detune of [-3, 3]) {
        const osc = context.createOscillator();
        const env = context.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime(detune, t);

        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(peak * 0.55, t + 0.022);
        env.gain.exponentialRampToValueAtTime(peak * 0.18, t + 0.32);
        env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

        osc.connect(env).connect(dest);
        osc.start(t);
        osc.stop(t + duration + 0.08);
      }

      // 空灵八度光晕泛音（2x）：清透但不刺耳
      const shimmer = context.createOscillator();
      const shimmerEnv = context.createGain();
      shimmer.type = "sine";
      shimmer.frequency.setValueAtTime(hz * 2, t);
      shimmerEnv.gain.setValueAtTime(0.0001, t);
      shimmerEnv.gain.linearRampToValueAtTime(peak * 0.16, t + 0.035);
      shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, t + duration * 0.65);
      shimmer.connect(shimmerEnv).connect(dest);
      shimmer.start(t);
      shimmer.stop(t + duration * 0.68 + 0.05);

      // 极轻高阶晶莹泛音（3x 纯十二度）：起音一闪即逝，赋予水晶质感
      if (hz * 3 < 5200) {
        const glint = context.createOscillator();
        const glintEnv = context.createGain();
        glint.type = "sine";
        glint.frequency.setValueAtTime(hz * 3, t);
        glintEnv.gain.setValueAtTime(0.0001, t);
        glintEnv.gain.linearRampToValueAtTime(peak * 0.055, t + 0.012);
        glintEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
        glint.connect(glintEnv).connect(dest);
        glint.start(t);
        glint.stop(t + 0.3);
      }
    },

    /**
     * 柔和星海拨弦（留存 / 展开 / 撤回 / 回到星空）：
     * 温暖三角波经低通柔化 + 深空混响。
     */
    pluck(note: string | number, opts: PlayOptions = {}) {
      const { delay = 0, duration = 0.95, velocity = 0.38, pan = 0 } = opts;
      const t = context.currentTime + delay;
      const hz = noteToHz(note);
      const peak = velocity * 0.22;
      const dest = routeTarget(spaceInput, pan);

      const osc = context.createOscillator();
      const filter = context.createBiquadFilter();
      const env = context.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(hz, t);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(Math.min(4200, hz * 4.5), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(420, hz * 1.4), t + duration * 0.75);
      filter.Q.value = 0.7;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.014);
      env.gain.exponentialRampToValueAtTime(peak * 0.14, t + 0.22);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      osc.connect(filter).connect(env).connect(dest);
      osc.start(t);
      osc.stop(t + duration + 0.08);
    },

    /**
     * 摸小猫：温暖俏皮的微滑音。
     */
    purr(fromNote: string, toNote: string, delay = 0, velocity = 0.34) {
      const t = context.currentTime + delay;
      const f1 = noteToHz(fromNote);
      const f2 = noteToHz(toNote);
      const peak = velocity * 0.2;

      const osc = context.createOscillator();
      const env = context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f1, t);
      osc.frequency.exponentialRampToValueAtTime(f2, t + 0.16);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);

      osc.connect(env).connect(spaceInput);
      osc.start(t);
      osc.stop(t + 0.45);
    },

    /**
     * 轻量 UI 微触音（按钮、开关、滑块、按键）：圆润克制，短混响不拖泥带水。
     */
    softTap(note: string | number, opts: PlayOptions = {}) {
      const { delay = 0, duration = 0.11, velocity = 0.22 } = opts;
      const t = context.currentTime + delay;
      const hz = noteToHz(note);
      const peak = velocity * 0.15;

      const osc = context.createOscillator();
      const env = context.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.008);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      osc.connect(env).connect(uiInput);
      osc.start(t);
      osc.stop(t + duration + 0.06);
    },
  };
}
