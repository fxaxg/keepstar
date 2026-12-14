// 轻量交互音效和钢琴共用手势解锁的 AudioContext。
const notes: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function createEffects(context: AudioContext) {
  const gain = context.createGain();
  gain.connect(context.destination);
  const input = context.createGain();
  const dry = context.createGain();
  const wet = context.createGain();
  dry.gain.value = Math.cos(.22 * Math.PI / 2);
  wet.gain.value = Math.sin(.22 * Math.PI / 2);
  input.connect(dry).connect(gain);

  // 与琴声独立的短混响，首个音符可立即播放。
  const reverb = context.createConvolver();
  const rate = context.sampleRate;
  const impulse = context.createBuffer(2, Math.ceil(rate * 1.51), rate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = impulse.getChannelData(channel);
    for (let i = Math.floor(.01 * rate); i < samples.length; i++) {
      samples[i] = (Math.random() * 2 - 1) * Math.exp(-5 * i / rate);
    }
  }
  reverb.buffer = impulse;
  input.connect(reverb).connect(wet).connect(gain);

  return {
    volume(value: number) {
      gain.gain.setTargetAtTime(value, context.currentTime, .04);
    },
    play(note: string | number, delay: number, duration: number, velocity: number) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const t = context.currentTime + delay;
      const peak = velocity * 10 ** (-14 / 20);
      oscillator.frequency.value = typeof note === "number" ? note
        : 440 * 2 ** ((notes[note[0]] - 9) / 12 + Number(note[1]) - 4);
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(peak, t + .014);
      envelope.gain.setTargetAtTime(peak * .02, t + .014, .035);
      envelope.gain.setTargetAtTime(0, t + duration, .11);
      oscillator.connect(envelope).connect(input);
      oscillator.start(t);
      oscillator.stop(t + duration + .55);
    },
  };
}
