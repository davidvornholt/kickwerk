// The parts that one-shot sounds are computed from, sample by sample, so that they are identical every time.
const TWO_TO_32 = 4_294_967_296;

// Mulberry32: the same seed always gives the same numbers from 0 to 1.
export const randomFrom = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d_2b_79_f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / TWO_TO_32;
  };
};

export const TAU = Math.PI * 2;

const coefficients = (type: 'bp' | 'hp' | 'lp', c: number, al: number) => {
  if (type === 'lp') {
    return [(1 - c) / 2, 1 - c, (1 - c) / 2] as const;
  }
  if (type === 'hp') {
    return [(1 + c) / 2, -(1 + c), (1 + c) / 2] as const;
  }
  return [al, 0, -al] as const;
};

// A low-pass, high-pass or band-pass filter for one sample after another
export const biquad = (
  type: 'bp' | 'hp' | 'lp',
  f: number,
  q: number,
  sr: number,
) => {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  const [b0, b1, b2] = coefficients(type, c, al);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x: number) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
};

export const render = (
  sr: number,
  dur: number,
  fn: (t: number, i: number) => number,
  peak = 0.95,
) => {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  let max = 1e-6;
  for (let i = 0; i < n; i += 1) {
    out[i] = fn(i / sr, i);
    max = Math.max(max, Math.abs(out[i]));
  }
  const fade = Math.min(n, Math.floor(sr * 0.008));
  for (let i = 0; i < n; i += 1) {
    out[i] *= peak / max;
    if (i > n - fade) {
      out[i] *= (n - i) / fade;
    }
  }
  return out;
};

export type Room = {
  readonly dur: number;
  readonly decay: number;
  readonly tone: number;
  readonly hp: number;
  readonly seed: number;
  // Seconds before the first reflection
  readonly pre: number;
};

// The echo of a room, for a convolver
export const reverberation = (ctx: BaseAudioContext, room: Room) => {
  const { dur, decay, tone, hp, seed, pre } = room;
  const { sampleRate: sr } = ctx;
  const buffer = ctx.createBuffer(2, Math.floor(sr * dur), sr);
  for (let ch = 0; ch < 2; ch += 1) {
    const r = randomFrom(seed + ch * 50);
    const d = buffer.getChannelData(ch);
    let y = 0;
    const h = biquad('hp', hp, 0.7, sr);
    let e = 0;
    for (let i = 0; i < d.length; i += 1) {
      const t = i / sr;
      const a = 1 - Math.exp((-TAU * tone * Math.exp(-t / (dur * 0.5))) / sr);
      y += a * (r() * 2 - 1 - y);
      d[i] = t < pre ? 0 : h(y) * Math.exp(-(t - pre) / decay);
      e += d[i] * d[i];
    }
    const k = 1 / Math.sqrt(e);
    for (let i = 0; i < d.length; i += 1) {
      d[i] *= k;
    }
  }
  return buffer;
};

const CURVE_POINTS = 4097;
export const curve = (fn: (x: number) => number) =>
  Float32Array.from({ length: CURVE_POINTS }, (_, i) =>
    fn((i / (CURVE_POINTS - 1)) * 2 - 1),
  );
