// One-shot sounds, computed sample by sample so they are identical every time.
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const TAU = Math.PI * 2;

const biquad = (type, f, q, sr) => {
  const w = (TAU * Math.min(f, sr * 0.45)) / sr;
  const c = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al;
  let b0;
  let b1;
  let b2;
  if (type === 'lp') [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2];
  else if (type === 'hp') [b0, b1, b2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  else [b0, b1, b2] = [al, 0, -al];
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - al) * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
};

const render = (sr, dur, fn, peak = 0.95) => {
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);
  let max = 1e-6;
  for (let i = 0; i < n; i++) {
    out[i] = fn(i / sr, i);
    max = Math.max(max, Math.abs(out[i]));
  }
  const fade = Math.min(n, Math.floor(sr * 0.008));
  for (let i = 0; i < n; i++) {
    out[i] *= peak / max;
    if (i > n - fade) out[i] *= (n - i) / fade;
  }
  return out;
};

// The same skin struck near the centre (doum) or the rim (tek).
// The centre excites the low mode, the rim favours the shorter, higher modes.
export const darbuka = (sr, rim = false) => {
  const r = rng(rim ? 19 : 23);
  const slap = biquad('bp', rim ? 4300 : 2100, 0.9, sr);
  const modes = rim
    ? [
        [310, 0.35, 0.045],
        [529, 0.8, 0.042],
        [837, 0.48, 0.03],
        [1230, 0.4, 0.022],
      ]
    : [
        [156, 1, 0.14],
        [248, 0.55, 0.08],
        [343, 0.34, 0.05],
        [597, 0.15, 0.02],
      ];
  return render(sr, 0.55, (t) => {
    const u = t + 0.002 * (1 - Math.exp(-t / 0.009));
    const skin = modes.reduce((v, [f, a, d]) => v + a * Math.sin(TAU * f * u) * Math.exp(-t / d), 0);
    const hand = slap(2 * r() - 1) * (rim ? 3.9 : 2.2) * Math.exp(-t / 0.015);
    return Math.tanh(1.3 * (skin + hand));
  });
};

export const shaker = (sr) => {
  const r = rng(33);
  const sand = biquad('hp', 4900, 0.8, sr);
  return render(sr, 0.18, (t) => sand(r() * 2 - 1) * Math.min(1, t / 0.021) * Math.exp(-t / 0.033));
};

// A hollow block and the short knock of the beater, at two different sizes.
export const wood = (sr, f) => {
  const r = rng(942);
  const tap = biquad('bp', 2400, 0.8, sr);
  return render(sr, 0.27, (t) => {
    const p = TAU * f * (t + 0.0007 * (1 - Math.exp(-t / 0.002)));
    const block = Math.sin(p) + 0.63 * Math.sin(2.53 * p) * Math.exp(-t / 0.026) + 0.4 * Math.sin(4.1 * p) * Math.exp(-t / 0.011);
    return Math.tanh(1.7 * block * Math.exp(-t / 0.048) + 2.4 * tap(2 * r() - 1) * Math.exp(-t / 0.006));
  });
};

// The beads arrive in two waves as the wrist turns back.
export const beads = (sr) => {
  const r = rng(35);
  const shell = biquad('bp', 5100, 1, sr);
  return render(sr, 0.19, (t) => {
    const density = Math.exp(-1 * ((t - 0.019) / 0.014) ** 2) + 0.6 * Math.exp(-1 * ((t - 0.09) / 0.026) ** 2);
    return shell(r() < 0.24 * density ? 2 * r() - 1 : 0);
  });
};

// Two offset sticks. The wires ring on through the second hit and get gated together.
export const backbeat = (sr) => {
  const r = rng(73);
  const wires = biquad('hp', 820, 0.65, sr);
  const room = biquad('lp', 5200, 0.7, sr);
  return render(sr, 0.22, (t) => {
    const u = Math.max(0, t - 0.018);
    const head = Math.sin(TAU * (175 * t + 0.68 * (1 - Math.exp(-t * 95)))) * Math.exp(-t / 0.073) + 0.46 * Math.sin(TAU * 293 * u) * Math.exp(-u / 0.045);
    const env = Math.exp(-t / 0.071) + (u > 0 ? 0.84 * Math.exp(-u / 0.12) : 0);
    return room(Math.tanh(2.1 * (head + wires(2 * r() - 1) * env))) * Math.min(1, (0.22 - t) * 22);
  });
};

export const brush = (sr, dur) => {
  const r = rng(99);
  const sand = biquad('bp', 3400, 0.68, sr);
  return render(sr, dur, (t) => sand(r() * 2 - 1) * (t / dur) ** 2 * (0.8 + 0.2 * Math.cos(TAU * 21 * t)));
};

// A pick damped against the bridge. The delay loop loses more treble with each pass.
export const mutedString = (sr, f) => {
  const r = rng(183);
  const length = Math.round(sr / f + 0.5);
  const line = Float32Array.from({ length }, () => r() * 2 - 1);
  const body = biquad('bp', 570, 0.85, sr);
  return render(sr, 0.32, (t, i) => {
    const j = i % length;
    const a = line[j];
    line[j] = 0.47 * (a + line[(j + 1) % length]);
    return Math.tanh(4 * body(a)) * Math.exp(-t / 0.106);
  });
};

// Three strokes in one beat, with overlapping tails.
export const triplet = (sr, bpm) => {
  const skins = [wood(sr, 350), wood(sr, 234), darbuka(sr)];
  const spacing = Math.round((sr * 20) / bpm);
  return render(sr, 0.62, (_, i) => skins.reduce((sum, hit, j) => sum + (hit[i - j * spacing] ?? 0) * (1 - 0.15 * j), 0));
};

// Slow a pair of gated snare hits to a stop over two beats at 150 bpm.
export const windDown = (sr) => {
  const hit = backbeat(sr);
  const drum = (i) => {
    const n = Math.floor(i);
    if (n < 0 || n + 1 >= hit.length) return 0;
    return hit[n] + (i - n) * (hit[n + 1] - hit[n]);
  };
  let head = 0;
  return render(sr, 0.8, (t) => {
    head += 1.18 * (1 - t / 0.8) ** 2;
    return (drum(head) + 0.85 * drum(head - 0.17 * sr)) * Math.min(1, (0.8 - t) * 5);
  });
};

export const kick = (sr, { f = 46, top = 190, sweep = 0.032, decay = 0.26, drive = 2.5, click = 0.5, tone = 2600 }) => {
  let ph = 0;
  const r = rng(7);
  const lp = biquad('lp', tone, 0.7, sr);
  const ck = biquad('hp', 2500, 0.7, sr);
  return render(sr, 0.4, (t) => {
    const fr = f + (top - f) * Math.exp(-t / sweep) + 900 * Math.exp(-t / 0.0035);
    ph += (TAU * fr) / sr;
    const env = t < 0.05 ? 1 : Math.exp(-(t - 0.05) / decay);
    const body = Math.tanh(drive * env * (Math.sin(ph) + 0.12)) - Math.tanh(drive * env * 0.12);
    return lp(body) * Math.min(1, env * 1.6) + click * 0.5 * ck(r() * 2 - 1) * Math.exp(-t / 0.004);
  });
};

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const metal = (t, k) => METAL.reduce((s, f) => s + ((t * f * k) % 1 < 0.5 ? 1 : -1), 0) / 6;

export const hat = (sr, { decay = 0.035, k = 1.6, hp = 7500, mix = 0.5, dur = decay * 7, seed = 1 }) => {
  const r = rng(seed);
  const a = biquad('hp', hp, 0.8, sr);
  const b = biquad('hp', hp * 0.8, 0.7, sr);
  return render(sr, dur, (t) => b(a(metal(t, k) * mix + (r() * 2 - 1) * (1 - mix))) * Math.exp(-t / decay), 0.8);
};

export const clap = (sr, { f = 1300, tail = 0.09 } = {}) => {
  const r = rng(3);
  const bp = biquad('bp', f, 1.1, sr);
  const hp = biquad('hp', 500, 0.7, sr);
  return render(sr, 0.55, (t) => {
    let e = 0;
    for (const o of [0, 0.011, 0.021]) if (t >= o) e = Math.max(e, Math.exp(-(t - o) / 0.0055));
    if (t > 0.03) e = Math.max(e, 0.8 * Math.exp(-(t - 0.03) / tail));
    const n = r() * 2 - 1;
    return Math.tanh(2.5 * hp(bp(n) * 1.6 + n * 0.12) * e);
  });
};

export const snare = (sr, { f = 185, noise = 0.8, decay = 0.13 } = {}) => {
  const r = rng(11);
  const hp = biquad('hp', 1100, 0.7, sr);
  let ph = 0;
  return render(sr, 0.45, (t) => {
    ph += (TAU * (f + 140 * Math.exp(-t / 0.012))) / sr;
    return Math.tanh(1.9 * (Math.sin(ph) * Math.exp(-t / 0.07) + noise * hp(r() * 2 - 1) * Math.exp(-t / decay)));
  });
};

// A tight snare for rolls. The wires carry the attack and two short,
// slightly inharmonic head modes give the strokes some weight.
export const rollSnare = (sr) => {
  const r = rng(88);
  const wires = biquad('bp', 2400, 0.74, sr);
  const shell = biquad('bp', 850, 0.82, sr);
  return render(sr, 0.26, (t) => {
    const n = r() * 2 - 1;
    const u = t + 0.002 * (1 - Math.exp(-t / 0.009));
    const skin = 0.52 * Math.sin(TAU * 183 * u) + 0.3 * Math.sin(TAU * 319 * u);
    const snap = 2.4 * wires(n) * Math.exp(-t / 0.047) + 2.8 * shell(n) * Math.exp(-t / 0.032);
    return Math.tanh(1.7 * (skin * Math.exp(-t / 0.033) + snap)) * Math.min(1, t / 0.0007);
  });
};

export const tom = (sr, f = 95) => {
  let ph = 0;
  return render(sr, 0.45, (t) => {
    ph += (TAU * f * (1 + 0.9 * Math.exp(-t / 0.03))) / sr;
    return Math.tanh(2 * Math.sin(ph) * Math.exp(-t / 0.13));
  });
};

export const rim = (sr) => {
  const bp = biquad('bp', 1750, 3, sr);
  const r = rng(5);
  return render(sr, 0.12, (t) => Math.tanh(4 * bp((r() * 2 - 1) * Math.exp(-t / 0.003) + Math.sin(TAU * 820 * t) * Math.exp(-t / 0.014))));
};

export const clang = (sr, { f = 410, ratio = 1.483, index = 6, decay = 0.11 } = {}) =>
  render(sr, 0.7, (t) => {
    const e = Math.exp(-t / decay);
    return Math.tanh(1.6 * Math.sin(TAU * f * t + index * e * Math.sin(TAU * f * ratio * t)) * e);
  });

export const crash = (sr) => {
  const r = rng(21);
  const edge = biquad('bp', 6800, 0.85, sr);
  const wash = biquad('bp', 4200, 1.2, sr);
  const hp = biquad('hp', 2900, 0.7, sr);
  return render(sr, 2.8, (t) => {
    const n = r() * 2 - 1;
    const stick = edge(n + metal(t, 3.1)) * Math.exp(-t / 0.094);
    const body = wash(n + 0.55 * metal(t, 2.7)) * Math.exp(-t / 0.59);
    return hp(stick + body * 1.4) * Math.min(1, t / 0.002);
  });
};

export const impact = (sr) => {
  const r = rng(31);
  const body = biquad('bp', 460, 0.72, sr);
  const air = biquad('bp', 1750, 0.75, sr);
  let ph = 0;
  return render(sr, 2, (t) => {
    ph += (TAU * (57 + 88 * Math.exp(-t / 0.067) + 360 * Math.exp(-t / 0.005))) / sr;
    const n = r() * 2 - 1;
    const boom = Math.sin(ph) * Math.exp(-t / 0.21);
    const room = 2.1 * body(n) * Math.exp(-t / 0.34) + air(n) * Math.exp(-t / 0.14);
    return Math.tanh(1.7 * (boom + room)) * Math.min(1, t / 0.001);
  });
};

export const bell = (sr, f = 349.2) => {
  const parts = [
    [0.5, 0.6, 2.6],
    [1, 1, 2],
    [1.19, 0.6, 1.5],
    [1.5, 0.4, 1.3],
    [2, 0.7, 1.1],
    [2.74, 0.35, 0.7],
    [3.76, 0.25, 0.45],
    [5.4, 0.15, 0.25],
  ];
  return render(sr, 5, (t) => parts.reduce((s, [m, a, d]) => s + a * Math.sin(TAU * f * m * t) * Math.exp(-t / d), 0) * Math.min(1, t / 0.002));
};

export const firework = (sr, seed = 1) => {
  const r = rng(seed * 97);
  const lp = biquad('lp', 420, 0.8, sr);
  const hp = biquad('hp', 3000, 0.8, sr);
  const boom = 0.75;
  let ph = 0;
  let spark = 0;
  return render(sr, 3.4, (t) => {
    if (t < boom) {
      ph += (TAU * (1500 + 1900 * (t / boom) + 40 * Math.sin(TAU * 27 * t))) / sr;
      return 0.1 * Math.sin(ph) * Math.min(1, t * 8) * (1 - t / boom / 1.5);
    }
    const u = t - boom;
    if (u > 0.25 && r() < 0.0011 * Math.exp(-u / 1.1)) spark = 0.5 + r() * 0.5;
    spark *= 0.988;
    const n = r() * 2 - 1;
    return Math.tanh(3.2 * lp(n) * Math.exp(-u / 0.32) * 2) + hp(n) * (0.35 * Math.exp(-u / 0.05) + 0.8 * spark);
  });
};

export const reverbIR = (ctx, { dur = 2.6, decay = 0.55, tone = 5200, hp = 250, seed = 4, pre = 0.012 }) => {
  const { sampleRate: sr } = ctx;
  const buf = ctx.createBuffer(2, Math.floor(sr * dur), sr);
  for (let ch = 0; ch < 2; ch++) {
    const r = rng(seed + ch * 50);
    const d = buf.getChannelData(ch);
    let y = 0;
    const h = biquad('hp', hp, 0.7, sr);
    let e = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const a = 1 - Math.exp((-TAU * tone * Math.exp(-t / (dur * 0.5))) / sr);
      y += a * (r() * 2 - 1 - y);
      d[i] = t < pre ? 0 : h(y) * Math.exp(-(t - pre) / decay);
      e += d[i] * d[i];
    }
    const k = 1 / Math.sqrt(e);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return buf;
};

export const curve = (fn, n = 4097) => Float32Array.from({ length: n }, (_, i) => fn((i / (n - 1)) * 2 - 1));
