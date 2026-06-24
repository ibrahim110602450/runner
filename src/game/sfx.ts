// Tiny WebAudio SFX synth — no external assets needed.
let ctx: AudioContext | null = null;
let muted = false;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function setSfxMuted(m: boolean) {
  muted = m;
}

function tone(opts: {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  duration: number;
  volume?: number;
  delay?: number;
}) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = opts.type ?? "square";
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(opts.endFreq, t0 + opts.duration);
  const v = opts.volume ?? 0.15;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + opts.duration + 0.02);
}

function noise(duration: number, volume = 0.2) {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * duration), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(ac.destination);
  src.start();
}

export const sfx = {
  jump: () => tone({ freq: 420, endFreq: 760, type: "square", duration: 0.12, volume: 0.12 }),
  coin: () => {
    tone({ freq: 880, type: "square", duration: 0.06, volume: 0.12 });
    tone({ freq: 1320, type: "square", duration: 0.09, volume: 0.12, delay: 0.06 });
  },
  hit: () => {
    tone({ freq: 220, endFreq: 60, type: "sawtooth", duration: 0.28, volume: 0.2 });
    noise(0.18, 0.15);
  },
};
