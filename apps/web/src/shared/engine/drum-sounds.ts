// One-shot sounds, computed sample by sample.
import type { KickShape } from '../music/types';
import { biquad, randomFrom, render, TAU } from './synthesis';

// The same skin struck near the centre (doum) or the rim (tek).
// The centre excites the low mode, the rim favours the shorter, higher modes.
export const darbuka = (sr: number, atRim = false) => {
  const r = randomFrom(atRim ? 19 : 23);
  const slap = biquad('bp', atRim ? 4300 : 2100, 0.9, sr);
  const modes = atRim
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
    const skin = modes.reduce(
      (v, [f, a, d]) => v + a * Math.sin(TAU * f * u) * Math.exp(-t / d),
      0,
    );
    const hand = slap(2 * r() - 1) * (atRim ? 3.9 : 2.2) * Math.exp(-t / 0.015);
    return Math.tanh(1.3 * (skin + hand));
  });
};

export const shaker = (sr: number) => {
  const r = randomFrom(33);
  const sand = biquad('hp', 4900, 0.8, sr);
  return render(
    sr,
    0.18,
    (t) => sand(r() * 2 - 1) * Math.min(1, t / 0.021) * Math.exp(-t / 0.033),
  );
};

// A hollow block and the short knock of the beater, at two different sizes.
export const wood = (sr: number, f: number) => {
  const r = randomFrom(942);
  const tap = biquad('bp', 2400, 0.8, sr);
  return render(sr, 0.27, (t) => {
    const p = TAU * f * (t + 0.0007 * (1 - Math.exp(-t / 0.002)));
    const block =
      Math.sin(p) +
      0.63 * Math.sin(2.53 * p) * Math.exp(-t / 0.026) +
      0.4 * Math.sin(4.1 * p) * Math.exp(-t / 0.011);
    return Math.tanh(
      1.7 * block * Math.exp(-t / 0.048) +
        2.4 * tap(2 * r() - 1) * Math.exp(-t / 0.006),
    );
  });
};

// The beads arrive in two waves as the wrist turns back.
export const beads = (sr: number) => {
  const r = randomFrom(35);
  const shell = biquad('bp', 5100, 1, sr);
  return render(sr, 0.19, (t) => {
    const density =
      Math.exp(-1 * ((t - 0.019) / 0.014) ** 2) +
      0.6 * Math.exp(-1 * ((t - 0.09) / 0.026) ** 2);
    return shell(r() < 0.24 * density ? 2 * r() - 1 : 0);
  });
};

// Two offset sticks. The wires ring on through the second hit and get gated together.
export const backbeat = (sr: number) => {
  const r = randomFrom(73);
  const wires = biquad('hp', 820, 0.65, sr);
  const room = biquad('lp', 5200, 0.7, sr);
  return render(sr, 0.22, (t) => {
    const u = Math.max(0, t - 0.018);
    const head =
      Math.sin(TAU * (175 * t + 0.68 * (1 - Math.exp(-t * 95)))) *
        Math.exp(-t / 0.073) +
      0.46 * Math.sin(TAU * 293 * u) * Math.exp(-u / 0.045);
    const env = Math.exp(-t / 0.071) + (u > 0 ? 0.84 * Math.exp(-u / 0.12) : 0);
    return (
      room(Math.tanh(2.1 * (head + wires(2 * r() - 1) * env))) *
      Math.min(1, (0.22 - t) * 22)
    );
  });
};

export const brush = (sr: number, dur: number) => {
  const r = randomFrom(99);
  const sand = biquad('bp', 3400, 0.68, sr);
  return render(
    sr,
    dur,
    (t) =>
      sand(r() * 2 - 1) * (t / dur) ** 2 * (0.8 + 0.2 * Math.cos(TAU * 21 * t)),
  );
};

// A pick damped against the bridge. The delay loop loses more treble with each pass.
export const mutedString = (sr: number, f: number) => {
  const r = randomFrom(183);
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
export const triplet = (sr: number, bpm: number) => {
  const skins = [wood(sr, 350), wood(sr, 234), darbuka(sr)];
  const spacing = Math.round((sr * 20) / bpm);
  return render(sr, 0.62, (_, i) =>
    skins.reduce(
      (sum, hit, j) => sum + (hit[i - j * spacing] ?? 0) * (1 - 0.15 * j),
      0,
    ),
  );
};

// Slow a pair of gated snare hits to a stop over two beats at 150 bpm.
export const windDown = (sr: number) => {
  const hit = backbeat(sr);
  const drum = (i: number) => {
    const n = Math.floor(i);
    if (n < 0 || n + 1 >= hit.length) {
      return 0;
    }
    return hit[n] + (i - n) * (hit[n + 1] - hit[n]);
  };
  let head = 0;
  return render(sr, 0.8, (t) => {
    head += 1.18 * (1 - t / 0.8) ** 2;
    return (
      (drum(head) + 0.85 * drum(head - 0.17 * sr)) * Math.min(1, (0.8 - t) * 5)
    );
  });
};

export const kick = (
  sr: number,
  {
    f = 46,
    top = 190,
    sweep = 0.032,
    decay = 0.26,
    drive = 2.5,
    click = 0.5,
    tone = 2600,
  }: KickShape,
) => {
  let ph = 0;
  const r = randomFrom(7);
  const lp = biquad('lp', tone, 0.7, sr);
  const ck = biquad('hp', 2500, 0.7, sr);
  return render(sr, 0.4, (t) => {
    const fr =
      f + (top - f) * Math.exp(-t / sweep) + 900 * Math.exp(-t / 0.0035);
    ph += (TAU * fr) / sr;
    const env = t < 0.05 ? 1 : Math.exp(-(t - 0.05) / decay);
    const body =
      Math.tanh(drive * env * (Math.sin(ph) + 0.12)) -
      Math.tanh(drive * env * 0.12);
    return (
      lp(body) * Math.min(1, env * 1.6) +
      click * 0.5 * ck(r() * 2 - 1) * Math.exp(-t / 0.004)
    );
  });
};

const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const metal = (t: number, k: number) =>
  METAL.reduce((s, f) => s + ((t * f * k) % 1 < 0.5 ? 1 : -1), 0) / 6;

export const hat = (
  sr: number,
  {
    decay = 0.035,
    k = 1.6,
    hp = 7500,
    mix = 0.5,
    dur = decay * 7,
    seed = 1,
  }: Partial<Record<'decay' | 'k' | 'hp' | 'mix' | 'dur' | 'seed', number>>,
) => {
  const r = randomFrom(seed);
  const a = biquad('hp', hp, 0.8, sr);
  const b = biquad('hp', hp * 0.8, 0.7, sr);
  return render(
    sr,
    dur,
    (t) =>
      b(a(metal(t, k) * mix + (r() * 2 - 1) * (1 - mix))) *
      Math.exp(-t / decay),
    0.8,
  );
};

export const clap = (
  sr: number,
  { f = 1300, tail = 0.09 }: Partial<Record<'f' | 'tail', number>> = {},
) => {
  const r = randomFrom(3);
  const bp = biquad('bp', f, 1.1, sr);
  const hp = biquad('hp', 500, 0.7, sr);
  return render(sr, 0.55, (t) => {
    let e = 0;
    for (const o of [0, 0.011, 0.021]) {
      if (t >= o) {
        e = Math.max(e, Math.exp(-(t - o) / 0.0055));
      }
    }
    if (t > 0.03) {
      e = Math.max(e, 0.8 * Math.exp(-(t - 0.03) / tail));
    }
    const n = r() * 2 - 1;
    return Math.tanh(2.5 * hp(bp(n) * 1.6 + n * 0.12) * e);
  });
};

export const snare = (
  sr: number,
  {
    f = 185,
    noise = 0.8,
    decay = 0.13,
  }: Partial<Record<'f' | 'noise' | 'decay', number>> = {},
) => {
  const r = randomFrom(11);
  const hp = biquad('hp', 1100, 0.7, sr);
  let ph = 0;
  return render(sr, 0.45, (t) => {
    ph += (TAU * (f + 140 * Math.exp(-t / 0.012))) / sr;
    return Math.tanh(
      1.9 *
        (Math.sin(ph) * Math.exp(-t / 0.07) +
          noise * hp(r() * 2 - 1) * Math.exp(-t / decay)),
    );
  });
};

// A tight snare for rolls. The wires carry the attack and two short,
// slightly inharmonic head modes give the strokes some weight.
export const rollSnare = (sr: number) => {
  const r = randomFrom(88);
  const wires = biquad('bp', 2400, 0.74, sr);
  const shell = biquad('bp', 850, 0.82, sr);
  return render(sr, 0.26, (t) => {
    const n = r() * 2 - 1;
    const u = t + 0.002 * (1 - Math.exp(-t / 0.009));
    const skin = 0.52 * Math.sin(TAU * 183 * u) + 0.3 * Math.sin(TAU * 319 * u);
    const snap =
      2.4 * wires(n) * Math.exp(-t / 0.047) +
      2.8 * shell(n) * Math.exp(-t / 0.032);
    return (
      Math.tanh(1.7 * (skin * Math.exp(-t / 0.033) + snap)) *
      Math.min(1, t / 0.0007)
    );
  });
};

export const tom = (sr: number, f = 95) => {
  let ph = 0;
  return render(sr, 0.45, (t) => {
    ph += (TAU * f * (1 + 0.9 * Math.exp(-t / 0.03))) / sr;
    return Math.tanh(2 * Math.sin(ph) * Math.exp(-t / 0.13));
  });
};

export const rim = (sr: number) => {
  const bp = biquad('bp', 1750, 3, sr);
  const r = randomFrom(5);
  return render(sr, 0.12, (t) =>
    Math.tanh(
      4 *
        bp(
          (r() * 2 - 1) * Math.exp(-t / 0.003) +
            Math.sin(TAU * 820 * t) * Math.exp(-t / 0.014),
        ),
    ),
  );
};

export const clang = (
  sr: number,
  {
    f = 410,
    ratio = 1.483,
    index = 6,
    decay = 0.11,
  }: Partial<Record<'f' | 'ratio' | 'index' | 'decay', number>> = {},
) =>
  render(sr, 0.7, (t) => {
    const e = Math.exp(-t / decay);
    return Math.tanh(
      1.6 *
        Math.sin(TAU * f * t + index * e * Math.sin(TAU * f * ratio * t)) *
        e,
    );
  });

export const crash = (sr: number) => {
  const r = randomFrom(21);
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

export const impact = (sr: number) => {
  const r = randomFrom(31);
  const body = biquad('bp', 460, 0.72, sr);
  const air = biquad('bp', 1750, 0.75, sr);
  let ph = 0;
  return render(sr, 2, (t) => {
    ph +=
      (TAU * (57 + 88 * Math.exp(-t / 0.067) + 360 * Math.exp(-t / 0.005))) /
      sr;
    const n = r() * 2 - 1;
    const boom = Math.sin(ph) * Math.exp(-t / 0.21);
    const room =
      2.1 * body(n) * Math.exp(-t / 0.34) + air(n) * Math.exp(-t / 0.14);
    return Math.tanh(1.7 * (boom + room)) * Math.min(1, t / 0.001);
  });
};

export const bell = (sr: number, f = 349.2) => {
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
  return render(
    sr,
    5,
    (t) =>
      parts.reduce(
        (s, [m, a, d]) => s + a * Math.sin(TAU * f * m * t) * Math.exp(-t / d),
        0,
      ) * Math.min(1, t / 0.002),
  );
};

export const firework = (sr: number, seed = 1) => {
  const r = randomFrom(seed * 97);
  const lp = biquad('lp', 420, 0.8, sr);
  const hp = biquad('hp', 3000, 0.8, sr);
  const boom = 0.75;
  let ph = 0;
  let spark = 0;
  return render(sr, 3.4, (t) => {
    if (t < boom) {
      ph +=
        (TAU * (1500 + 1900 * (t / boom) + 40 * Math.sin(TAU * 27 * t))) / sr;
      return 0.1 * Math.sin(ph) * Math.min(1, t * 8) * (1 - t / boom / 1.5);
    }
    const u = t - boom;
    if (u > 0.25 && r() < 0.0011 * Math.exp(-u / 1.1)) {
      spark = 0.5 + r() * 0.5;
    }
    spark *= 0.988;
    const n = r() * 2 - 1;
    return (
      Math.tanh(3.2 * lp(n) * Math.exp(-u / 0.32) * 2) +
      hp(n) * (0.35 * Math.exp(-u / 0.05) + 0.8 * spark)
    );
  });
};
