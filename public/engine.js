import * as dsp from './dsp.js';
import { createSet } from './set.js';
import { barsOf, HALF, HALVES, JOURNEY, LAYERS, SECTIONS, TRACKS } from './tracks.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Mix level of each layer, set from measured spectra of test renders.
const TRIM = { kick: 0.86, rumble: 0.9, bass: 0.9, hats: 2.3, perc: 1.55, brk: 1.15, seq: 1.75, hook: 1.75, stab: 1.75, pad: 1.1 };

// Synth sounds. env is the filter's movement: it jumps to `peak` and falls to `sus` within `fd` seconds.
const SYNTHS = {
  mallet: {
    osc: [
      ['sine', 0, 0.92],
      ['triangle', -1200, 0.38],
      ['sine', 2400, 0.12],
    ],
    fm: 3,
    q: 0.65,
    base: 440,
    peak: 2030,
    fd: 0.058,
    a: 0.002,
    d: 0.26,
    s: 0.06,
    r: 0.2,
    gain: 0.34,
    rev: 0.29,
    dly: 0.23,
  },
  bounce: {
    osc: [
      ['triangle', 0, 0.75],
      ['square', 0, 0.18],
      ['sine', 1200, 0.42],
    ],
    q: 0.7,
    base: 200,
    peak: 650,
    fd: 0.09,
    a: 0.004,
    d: 0.24,
    s: 0.41,
    r: 0.052,
    gain: 0.61,
    drive: 1.7,
    bend: 4,
    bendTime: 0.026,
  },
  motor: {
    osc: [
      ['sawtooth', -14, 0.4],
      ['sawtooth', 15, 0.38],
      ['square', 702, 0.16],
      ['sine', -1200, 0.39],
    ],
    q: 0.6,
    base: 370,
    peak: 1650,
    fd: 0.23,
    a: 0.009,
    d: 0.41,
    s: 0.58,
    r: 0.085,
    gain: 0.34,
    rev: 0.17,
    dly: 0.21,
    drive: 2.3,
    bend: -4,
    bendTime: 0.074,
    wide: 0.38,
  },
  brake: {
    osc: [
      ['sine', 0, 0.88],
      ['square', 1203, 0.19],
      ['triangle', -6, 0.38],
    ],
    q: 0.8,
    base: 165,
    peak: 710,
    fd: 0.21,
    a: 0.006,
    d: 0.28,
    s: 0.72,
    r: 0.04,
    gain: 0.52,
    drive: 1.6,
  },
  horn: {
    osc: [
      ['triangle', 0, 0.52],
      ['sawtooth', -5, 0.38],
      ['sawtooth', 6, 0.32],
      ['sine', 1200, 0.16],
    ],
    q: 0.6,
    base: 510,
    peak: 1260,
    fd: 0.48,
    a: 0.075,
    d: 0.62,
    s: 0.48,
    r: 0.41,
    gain: 0.35,
    rev: 0.55,
    dly: 0.34,
    bend: -1.3,
    bendTime: 0.14,
    wide: 0.47,
  },
  tape: {
    osc: [
      ['sawtooth', -5, 0.48],
      ['triangle', 7, 0.54],
      ['square', 1202, 0.11],
    ],
    q: 0.8,
    base: 260,
    peak: 1560,
    fd: 0.18,
    a: 0.012,
    d: 0.34,
    s: 0.14,
    r: 0.32,
    gain: 0.37,
    rev: 0.68,
    dly: 1.12,
    wide: 0.66,
  },
  pick: {
    osc: [
      ['sawtooth', 0, 0.46],
      ['square', 5, 0.23],
      ['triangle', 1200, 0.31],
    ],
    q: 0.8,
    base: 480,
    peak: 2500,
    fd: 0.082,
    a: 0.003,
    d: 0.19,
    s: 0.08,
    r: 0.12,
    gain: 0.32,
    rev: 0.2,
    dly: 0.32,
    bend: 0.7,
    bendTime: 0.022,
    drive: 1.65,
  },
  // Short FM strike with a long, hollow tail.
  tube: {
    osc: [
      ['sine', 0, 0.85],
      ['triangle', -1200, 0.25],
    ],
    fm: 3.68,
    q: 2,
    base: 650,
    peak: 4400,
    fd: 0.13,
    a: 0.002,
    d: 0.24,
    s: 0.13,
    r: 0.26,
    gain: 0.4,
    rev: 0.57,
    dly: 0.52,
  },
  reed: {
    osc: [
      ['sawtooth', 5, 0.44],
      ['square', -4, 0.23],
      ['triangle', -1200, 0.42],
    ],
    q: 1.5,
    base: 690,
    peak: 1850,
    fd: 0.1,
    a: 0.007,
    d: 0.26,
    s: 0.42,
    r: 0.09,
    gain: 0.31,
    rev: 0.26,
    dly: 0.35,
    bend: -1.6,
    bendTime: 0.024,
  },
  swell: {
    osc: [
      ['sawtooth', -10, 0.32],
      ['sawtooth', 8, 0.36],
      ['sawtooth', 3, 0.27],
      ['triangle', -1200, 0.22],
    ],
    wide: 0.78,
    q: 1.2,
    base: 1650,
    peak: 4400,
    fd: 0.38,
    a: 0.042,
    d: 0.47,
    s: 0.63,
    r: 0.27,
    gain: 0.31,
    rev: 0.46,
    dly: 0.17,
  },
  haze: {
    osc: [
      ['sawtooth', -10, 0.31],
      ['sawtooth', 12, 0.34],
      ['triangle', 0, 0.33],
      ['sawtooth', 1205, 0.13],
    ],
    wide: 0.73,
    q: 0.5,
    base: 890,
    peak: 2100,
    fd: 0.27,
    a: 0.028,
    d: 0.36,
    s: 0.48,
    r: 0.32,
    gain: 0.235,
    rev: 0.44,
    dly: 0.22,
  },
  tine: {
    osc: [
      ['sine', 0, 0.9],
      ['sine', 1203, 0.28],
      ['triangle', -7, 0.18],
    ],
    fm: 2,
    q: 1,
    base: 850,
    peak: 3800,
    fd: 0.11,
    a: 0.006,
    d: 0.37,
    s: 0.24,
    r: 0.34,
    gain: 0.3,
    rev: 0.36,
    dly: 0.53,
  },
  // A hollow wooden bar, struck and gone.
  wood: {
    osc: [
      ['sine', 0, 0.95],
      ['triangle', 1200, 0.16],
      ['triangle', -1200, 0.2],
    ],
    fm: 2.76,
    q: 0.8,
    base: 700,
    peak: 3300,
    fd: 0.07,
    a: 0.002,
    d: 0.14,
    s: 0.08,
    r: 0.12,
    gain: 0.42,
    rev: 0.3,
    dly: 0.34,
  },
  reese: {
    osc: [
      ['sawtooth', 1215, 0.4],
      ['sawtooth', 1182, 0.4],
      ['sine', 0, 0.85],
    ],
    q: 4,
    base: 255,
    peak: 1300,
    fd: 0.26,
    a: 0.009,
    d: 0.38,
    s: 0.64,
    r: 0.065,
    gain: 0.46,
    drive: 2.3,
  },
  pulse: {
    osc: [
      ['sine', 0, 0.85],
      ['square', -2, 0.2],
      ['sawtooth', 1206, 0.35],
    ],
    q: 3.5,
    base: 150,
    peak: 740,
    fd: 0.06,
    a: 0.003,
    d: 0.17,
    s: 0.58,
    r: 0.037,
    gain: 0.54,
    drive: 1.9,
  },
  pluck: {
    osc: [
      ['sawtooth', 0, 0.5],
      ['square', 6, 0.35],
      ['sine', -1200, 0.3],
    ],
    q: 5,
    base: 260,
    peak: 3400,
    fd: 0.13,
    a: 0.002,
    d: 0.22,
    s: 0.12,
    r: 0.12,
    gain: 0.3,
    rev: 0.25,
    dly: 0.45,
  },
  organ: {
    osc: [
      ['sine', 0, 0.6],
      ['sine', 1200, 0.45],
      ['sine', 1902, 0.25],
      ['square', 0, 0.12],
    ],
    q: 1,
    base: 900,
    peak: 2600,
    fd: 0.12,
    a: 0.002,
    d: 0.2,
    s: 0.45,
    r: 0.07,
    gain: 0.34,
    rev: 0.12,
    dly: 0.25,
  },
  hoover: {
    osc: [
      ['sawtooth', -14, 0.4],
      ['sawtooth', 13, 0.4],
      ['square', -1200, 0.35],
      ['sawtooth', 1207, 0.2],
    ],
    q: 2,
    base: 900,
    peak: 4200,
    fd: 0.2,
    a: 0.004,
    d: 0.3,
    s: 0.75,
    r: 0.12,
    gain: 0.26,
    rev: 0.22,
    dly: 0.2,
    bend: 5,
    drive: 2.5,
  },
  saw: {
    osc: [
      ['sawtooth', -19, 0.2],
      ['sawtooth', -11, 0.22],
      ['sawtooth', -4, 0.24],
      ['sawtooth', 5, 0.24],
      ['sawtooth', 12, 0.22],
      ['sawtooth', 20, 0.2],
      ['sawtooth', -1200, 0.16],
    ],
    q: 0.8,
    base: 1800,
    peak: 8200,
    fd: 0.3,
    a: 0.004,
    d: 0.4,
    s: 0.75,
    r: 0.2,
    gain: 0.3,
    rev: 0.3,
    dly: 0.25,
    wide: 0.7,
  },
  acid: {
    osc: [
      ['sawtooth', 0, 0.6],
      ['triangle', 0, 0.42],
    ],
    q: 0.8,
    base: 180,
    peak: 880,
    fd: 0.105,
    a: 0.004,
    d: 0.21,
    s: 0.48,
    r: 0.05,
    gain: 0.265,
    rev: 0.14,
    dly: 0.23,
    drive: 1.65,
  },
  drift: {
    osc: [
      ['triangle', -6, 0.56],
      ['sawtooth', 6, 0.38],
      ['square', -1200, 0.11],
    ],
    q: 0.5,
    base: 390,
    peak: 1380,
    fd: 0.145,
    a: 0.008,
    d: 0.23,
    s: 0.4,
    r: 0.1,
    gain: 0.31,
    rev: 0.25,
    dly: 0.39,
    wide: 0.5,
  },
  rave: {
    osc: [
      ['sawtooth', -9, 0.35],
      ['sawtooth', 9, 0.35],
      ['square', 1200, 0.15],
    ],
    q: 2,
    base: 700,
    peak: 5600,
    fd: 0.14,
    a: 0.002,
    d: 0.2,
    s: 0.25,
    r: 0.12,
    gain: 0.2,
    rev: 0.4,
    dly: 0.35,
    wide: 0.5,
  },
  dub: {
    osc: [
      ['sawtooth', -8, 0.4],
      ['sawtooth', 8, 0.4],
    ],
    q: 3.5,
    base: 320,
    peak: 1700,
    fd: 0.16,
    a: 0.003,
    d: 0.2,
    s: 0.12,
    r: 0.2,
    gain: 0.24,
    rev: 0.6,
    dly: 0.7,
    wide: 0.6,
  },
  sub: {
    osc: [
      ['sine', 0, 0.9],
      ['triangle', 0, 0.35],
    ],
    q: 0.7,
    base: 260,
    peak: 420,
    fd: 0.1,
    a: 0.004,
    d: 0.2,
    s: 0.8,
    r: 0.03,
    gain: 0.62,
    drive: 1.6,
  },
  roll: {
    osc: [
      ['sawtooth', 0, 0.5],
      ['square', -5, 0.3],
      ['sine', 0, 0.55],
    ],
    q: 4,
    base: 170,
    peak: 950,
    fd: 0.09,
    a: 0.003,
    d: 0.12,
    s: 0.55,
    r: 0.025,
    gain: 0.5,
    drive: 1.6,
  },
  grit: {
    osc: [
      ['sawtooth', -6, 0.5],
      ['sawtooth', 7, 0.5],
      ['sine', -1200, 0.5],
    ],
    q: 3,
    base: 280,
    peak: 1700,
    fd: 0.13,
    a: 0.002,
    d: 0.2,
    s: 0.7,
    r: 0.03,
    gain: 0.34,
    drive: 5,
  },
};
// For playing along: soft sounds that stay behind the track.
Object.assign(SYNTHS, {
  soft: {
    osc: [
      ['triangle', -4, 0.6],
      ['sine', 3, 0.5],
      ['sine', 1200, 0.12],
    ],
    q: 0.7,
    base: 900,
    peak: 2600,
    fd: 0.25,
    a: 0.004,
    d: 0.7,
    s: 0.3,
    r: 0.35,
    gain: 0.3,
    rev: 0.4,
    dly: 0.25,
  },
  glass: {
    osc: [
      ['sine', 0, 0.6],
      ['sine', 1200, 0.22],
      ['sine', 2786, 0.07],
    ],
    q: 0.7,
    base: 2200,
    peak: 5000,
    fd: 0.2,
    a: 0.002,
    d: 0.5,
    s: 0.08,
    r: 0.5,
    gain: 0.42,
    rev: 0.6,
    dly: 0.45,
  },
  air: {
    osc: [
      ['sawtooth', -10, 0.25],
      ['sawtooth', 9, 0.25],
      ['triangle', 0, 0.3],
    ],
    q: 0.6,
    base: 700,
    peak: 1300,
    fd: 0.9,
    a: 0.18,
    d: 0.8,
    s: 0.8,
    r: 0.7,
    gain: 0.55,
    rev: 0.7,
    dly: 0.2,
    wide: 0.6,
  },
});
export const LEADS = { soft: 'Weich', glass: 'Glas', air: 'Fläche', organ: 'Orgel' };

const parseRow = (row) =>
  row
    .trim()
    .split(/\s+/)
    .map((x) => (x === '.' ? null : { n: Number.parseInt(x, 10), acc: x.includes('!'), slide: x.includes('~'), steps: Number(x.split(':')[1] ?? 0) }));
const rowCache = new Map();
const notes = (row) => rowCache.get(row) ?? rowCache.set(row, parseRow(row)).get(row);
const at = (list, i) => list[i % list.length];

export const CHANNEL = { kick: 'drums', hats: 'drums', perc: 'drums', brk: 'drums', rumble: 'bass', bass: 'bass', seq: 'melody', hook: 'melody', stab: 'melody', pad: 'melody' };

/**
 * @param {any} ctx
 * @param {{ onStep?: (t: number, step: any) => void, onHit?: (t: number, kind: string, value?: any) => void }} [listeners]
 */
export const createEngine = (ctx, { onStep: reportStep = () => {}, onHit = () => {} } = {}) => {
  const sr = ctx.sampleRate;
  const gain = (v, dest) => {
    const g = ctx.createGain();
    g.gain.value = v;
    if (dest) g.connect(dest);
    return g;
  };
  const filter = (type, f, q, dest) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    if (dest) b.connect(dest);
    return b;
  };
  const shaper = (fn, dest, over = '2x') => {
    const s = ctx.createWaveShaper();
    s.curve = dsp.curve(fn);
    s.oversample = over;
    if (dest) s.connect(dest);
    return s;
  };
  const toBuf = (data) => {
    const b = ctx.createBuffer(1, data.length, sr);
    b.copyToChannel(data, 0);
    return b;
  };

  // Master, from the end backwards. The last shaper can never exceed 0.89 (−1 dBFS).
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.connect(ctx.destination);
  const ceiling = shaper(
    (x) => {
      const a = Math.abs(x);
      const k = 0.7;
      return Math.sign(x) * 0.89 * (a < k ? a : k + (1 - k) * Math.tanh((a - k) / (1 - k)));
    },
    analyser,
    'none',
  );
  const out = gain(0.9, ceiling);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -9;
  comp.ratio.value = 5;
  comp.knee.value = 6;
  comp.attack.value = 0.004;
  comp.release.value = 0.09;
  comp.connect(out);
  // Below 33 Hz a home speaker only moves air it can't turn into sound.
  // "Härte" turns these two down together with the drums.
  const bright = filter('highshelf', 3500, 0.7, comp);
  const punch = filter('lowshelf', 110, 0.7, bright);
  const guard = filter('highpass', 33, 0.7, punch);
  const stutterDry = gain(1, guard);
  const stutterWet = gain(0, guard);
  const stutterLine = ctx.createDelay(1);
  const stutterIn = gain(1, stutterLine);
  const stutterFb = gain(0, stutterLine);
  stutterLine.connect(stutterFb);
  stutterLine.connect(stutterWet);
  const gate = gain(1, stutterDry);
  gate.connect(stutterIn);
  const djHP = filter('highpass', 10, 0.9, gate);
  const djLP = filter('lowpass', 20000, 0.9, djHP);
  const autoHP = filter('highpass', 10, 0.8, djLP);
  const pre = gain(0.8, autoHP);

  const reverb = ctx.createConvolver();
  reverb.normalize = false;
  reverb.buffer = dsp.reverbIR(ctx, {});
  const music = gain(1, pre); // ducked by the kick
  reverb.connect(gain(0.9, music));
  const reverbIn = gain(1, reverb);
  const delay = ctx.createDelay(2);
  let echoBpm = 138;
  // The echo's only feedback path. For Web Audio low/high-pass filters Q is in dB.
  // Both filters are flat or attenuating, so every repeat loses at least 6 dB.
  delay.delayTime.value = 45 / echoBpm; // dotted eighth
  const delayIn = filter('highpass', 310, -3, delay);
  const delayOut = gain(1);
  delay.connect(filter('lowpass', 3600, -3, delayOut));
  delayOut.connect(gain(0.5, delayIn));
  delayOut.connect(gain(0.85, music));
  delayOut.connect(gain(0.16, reverbIn));

  const layers = {};
  for (const { id } of LAYERS) layers[id] = gain(TRIM[id], ['kick', 'hats', 'perc', 'brk'].includes(id) ? pre : music);
  const live = gain(1);
  // Leaves the low end to the track. Past `pre`, so you can play while the sequencer is stopped.
  live.connect(filter('highpass', 190, 0.6, autoHP));
  const fx = gain(1, pre);
  // One meter per channel of the mixer, for the synths and the recordings alike.
  const meters = Object.fromEntries(
    ['drums', 'bass', 'melody', 'live'].map((id) => {
      const m = ctx.createAnalyser();
      m.fftSize = 1024;
      return [id, m];
    }),
  );
  for (const { id } of LAYERS) layers[id].connect(meters[CHANNEL[id]]);
  // One meter per layer for the waveform display
  const lanes = Object.fromEntries(
    [...LAYERS.map(({ id }) => [id, layers[id]]), ['fx', fx]].map(([id, node]) => {
      const m = ctx.createAnalyser();
      m.fftSize = 1024;
      node.connect(m);
      return [id, m];
    }),
  );
  live.connect(meters.live);
  const deckOut = gain(1, autoHP); // recordings are already mastered, so they skip `pre`
  // Tap the dry channels. Sending pre would feed the entire reverb and delay
  // back through themselves. Leave the low end and most of the drums dry.
  const throwSend = gain(0);
  meters.melody.connect(throwSend);
  meters.drums.connect(filter('highpass', 680, -3, gain(0.68, throwSend)));
  throwSend.connect(delayIn);
  throwSend.connect(gain(0.09, reverbIn));

  // Rumble: the kick through a dark room, distorted, and pushed away while the kick plays.
  const rumbleGain = gain(0, layers.rumble);
  const rumbleDuck = gain(1, rumbleGain);
  const rumbleShape = shaper((x) => Math.tanh(3 * x) * 0.6, rumbleDuck);
  const rumbleLP2 = filter('lowpass', 105, 0.8, rumbleShape);
  const rumbleLP = filter('lowpass', 125, 0.8, rumbleLP2);
  const rumbleConv = ctx.createConvolver();
  rumbleConv.normalize = false;
  rumbleConv.buffer = dsp.reverbIR(ctx, { dur: 1.2, decay: 0.26, tone: 500, hp: 28, seed: 9, pre: 0.03 });
  rumbleConv.connect(gain(2.2, rumbleLP));

  const kit = {
    triplet: toBuf(dsp.triplet(sr, 141)),
    windDown: toBuf(dsp.windDown(sr)),
    block: toBuf(dsp.wood(sr, 234)),
    knock: toBuf(dsp.wood(sr, 350)),
    beads: toBuf(dsp.beads(sr)),
    backbeat: toBuf(dsp.backbeat(sr)),
    brush: toBuf(dsp.brush(sr, 0.22)),
    swell: toBuf(dsp.brush(sr, 0.44)),
    mute: toBuf(dsp.mutedString(sr, 165)),
    chank: toBuf(dsp.mutedString(sr, 247)),
    hatC: toBuf(dsp.hat(sr, { decay: 0.026 })),
    hatC2: toBuf(dsp.hat(sr, { decay: 0.045, seed: 2, hp: 6500 })),
    hatO: toBuf(dsp.hat(sr, { decay: 0.12, k: 1.5, seed: 3, dur: 0.5 })),
    ride: toBuf(dsp.hat(sr, { decay: 0.3, k: 2.3, hp: 4800, mix: 0.75, seed: 4, dur: 1.2 })),
    clap: toBuf(dsp.clap(sr)),
    snare: toBuf(dsp.snare(sr)),
    ghost: toBuf(dsp.snare(sr, { f: 210, noise: 0.5, decay: 0.05 })),
    bkick: toBuf(dsp.kick(sr, { f: 62, top: 180, decay: 0.09, drive: 2.4, click: 0.8, tone: 3800 })),
    doum: toBuf(dsp.darbuka(sr)),
    tek: toBuf(dsp.darbuka(sr, true)),
    shaker: toBuf(dsp.shaker(sr)),
    tick: toBuf(dsp.clang(sr, { f: 392, ratio: 2.67, index: 4, decay: 0.067 })),
    tom: toBuf(dsp.tom(sr)),
    rim: toBuf(dsp.rim(sr)),
    clang: toBuf(dsp.clang(sr)),
    clangLow: toBuf(dsp.clang(sr, { f: 170, ratio: 2.76, index: 5, decay: 0.16 })),
    roll: toBuf(dsp.rollSnare(sr)),
    hands: toBuf(dsp.clap(sr, { f: 1060, tail: 0.065 })),
    crash: toBuf(dsp.crash(sr)),
    impact: toBuf(dsp.impact(sr)),
    bell: toBuf(dsp.bell(sr)),
    fire1: toBuf(dsp.firework(sr, 1)),
    fire2: toBuf(dsp.firework(sr, 2)),
    fire3: toBuf(dsp.firework(sr, 3)),
    noise: toBuf(
      Float32Array.from(
        { length: sr * 2 },
        (
          (r) => () =>
            r() * 2 - 1
        )(dsp.rng(77)),
      ),
    ),
    kicks: TRACKS.map((t) => toBuf(dsp.kick(sr, t.kick))),
  };

  const play = (buf, t, vol, dest, { rate = 1, pan = 0, rev = 0, dly = 0, offset = 0 } = {}) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    // After the page was blocked, missed hits stay silent instead of sounding all at once.
    const g = gain(t < ctx.currentTime - 0.04 ? 0 : vol);
    s.connect(g);
    let tail = g;
    if (pan) {
      tail = ctx.createStereoPanner();
      tail.pan.value = pan;
      g.connect(tail);
    }
    tail.connect(dest);
    if (rev) tail.connect(gain(rev, reverbIn));
    if (dly) tail.connect(gain(dly, delayIn));
    s.start(t, offset);
    return s;
  };

  const drives = new Map();
  const driveFor = (k) =>
    drives.get(k) ??
    drives
      .set(
        k,
        dsp.curve((x) => Math.tanh(k * x) / Math.tanh(k)),
      )
      .get(k);

  // Plays one note. Without `dur` it sounds until the returned stop() is called.
  /**
   * @param {string} name @param {number} midi @param {number} t @param {any} dest
   * @param {{ dur?: number, vel?: number, open?: number, pan?: number, from?: number, send?: number, bend?: any }} [options]
   */
  const tone = (name, midi, t, dest, { dur, vel = 0.8, open = 0.5, pan = 0, from, send = 1, bend } = {}) => {
    const p = SYNTHS[name];
    const f = hz(midi);
    const amp = ctx.createGain();
    const peak = p.gain * vel;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(peak, t + p.a);
    amp.gain.setTargetAtTime(peak * p.s, t + p.a, p.d / 2.5);
    const o = 0.35 + open * 1.5;
    const lo = clamp(p.base * o, 60, 15000);
    const hi = clamp(p.peak * o * (0.6 + vel * 0.5), 80, 18000);
    const lp = filter('lowpass', hi, p.q);
    lp.frequency.setValueAtTime(hi, t);
    lp.frequency.setTargetAtTime(lo, t + p.a, p.fd / 1.6);
    let node = lp;
    if (name === 'acid' || name === 'dub' || name === 'roll') {
      const second = filter('lowpass', hi, 0.8);
      second.frequency.setValueAtTime(hi * 1.3, t);
      second.frequency.setTargetAtTime(lo * 1.6, t + p.a, p.fd / 1.6);
      lp.connect(second);
      node = second;
    }
    if (p.drive) {
      const s = ctx.createWaveShaper();
      s.curve = driveFor(p.drive);
      s.oversample = '2x';
      node.connect(s);
      node = s;
    }
    node.connect(amp);
    const oscs = [];
    p.osc.forEach(([type, cents, g], i) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.detune.value = cents;
      if (from !== undefined) {
        osc.frequency.setValueAtTime(hz(from), t);
        osc.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      } else if (p.bend) {
        osc.frequency.setValueAtTime(f * 2 ** (p.bend / 12), t);
        osc.frequency.exponentialRampToValueAtTime(f, t + (p.bendTime ?? 0.045));
      } else osc.frequency.value = f;
      if (p.fm && i === 0) {
        const mod = ctx.createOscillator();
        mod.frequency.value = f * p.fm;
        const depth = gain(0, osc.frequency);
        depth.gain.setValueAtTime(f * (0.6 + 4 * open) * vel, t);
        depth.gain.exponentialRampToValueAtTime(0.01 * f, t + 0.18);
        if (bend) bend.connect(mod.detune);
        mod.connect(depth);
        mod.start(t);
        oscs.push(mod);
      }
      if (bend) bend.connect(osc.detune);
      const og = gain(g);
      osc.connect(og);
      if (p.wide && ctx.createStereoPanner) {
        const sp = ctx.createStereoPanner();
        sp.pan.value = p.wide * (i % 2 ? 1 : -1) * (cents ? 1 : 0);
        og.connect(sp);
        sp.connect(lp);
      } else og.connect(lp);
      osc.start(t);
      oscs.push(osc);
    });
    let tail = amp;
    if (pan) {
      tail = ctx.createStereoPanner();
      tail.pan.value = pan;
      amp.connect(tail);
    }
    tail.connect(dest);
    if (p.rev) tail.connect(gain(p.rev * send, reverbIn));
    if (p.dly) tail.connect(gain(p.dly * send, delayIn));
    const stop = (when) => {
      amp.gain.cancelAndHoldAtTime(when);
      amp.gain.setTargetAtTime(0, when, p.r / 3);
      for (const x of oscs) x.stop(when + p.r * 2 + 0.05);
    };
    if (dur !== undefined) stop(t + dur);
    oscs[0].onended = () => {
      if (bend) for (const x of oscs) bend.disconnect(x.detune);
      amp.disconnect();
      if (tail !== amp) tail.disconnect();
    };
    return { stop };
  };

  const pad = (chord, base, t, dur, bright, vol = 0.075) => {
    const lp = filter('lowpass', 300, 1.2);
    lp.frequency.setValueAtTime(260 + 300 * bright, t);
    lp.frequency.linearRampToValueAtTime(500 + 3200 * bright, t + dur * 0.6);
    lp.frequency.linearRampToValueAtTime(400 + 1500 * bright, t + dur + 0.5);
    const g = gain(0, layers.pad);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.9, dur * 0.3));
    g.gain.setValueAtTime(vol, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.7);
    lp.connect(g);
    g.connect(gain(0.7, reverbIn));
    chord.forEach((n, i) => {
      for (const d of [-12, 11]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = hz(base + n);
        osc.detune.value = d + i;
        const sp = ctx.createStereoPanner();
        sp.pan.value = d < 0 ? -0.7 : 0.7;
        osc.connect(sp);
        sp.connect(lp);
        osc.start(t);
        osc.stop(t + dur + 0.75);
      }
    });
  };

  const rises = new Set();
  const riser = (t, dur, peak = 0.2) => {
    const s = ctx.createBufferSource();
    s.buffer = kit.noise;
    s.loop = true;
    const bp = filter('bandpass', 400, 1.6);
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = gain(0, fx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp);
    bp.connect(g);
    g.connect(gain(0.3, reverbIn));
    s.start(t);
    s.stop(t + dur + 0.02);
    rises.add((at) => {
      if (at >= t + dur - 0.05) return;
      g.gain.cancelAndHoldAtTime(at);
      g.gain.linearRampToValueAtTime(0, at + 0.03);
      s.stop(at + 0.04);
    });
  };
  // Ends every rising noise, also one that is still to come.
  const calm = (t) => {
    for (const end of rises) end(t);
    rises.clear();
  };

  const fall = (t, dur = 2.2) => {
    const s = ctx.createBufferSource();
    s.buffer = kit.noise;
    s.loop = true;
    const lp = filter('lowpass', 8000, 1);
    lp.frequency.setValueAtTime(8000, t);
    lp.frequency.exponentialRampToValueAtTime(200, t + dur);
    const g = gain(0, fx);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(lp);
    lp.connect(g);
    s.start(t);
    s.stop(t + dur);
  };

  // The pads stay playable while stop() has faded the sequencer out.
  const pads = gain(0.8, autoHP);
  const stab = (t, { root, scale }, step) => {
    const chord = gain(1.65, filter('highpass', 160, -3, pads));
    chord.connect(gain(0.22, reverbIn));
    // Keep the chord's own echoes audible even just after stopping. Each
    // repeat is darker and crosses to the other side of the stereo field.
    let tail = filter('highpass', 260, -3);
    chord.connect(tail);
    for (let i = 0; i < 4; i++) {
      const tap = ctx.createDelay(0.5);
      tap.delayTime.value = step * 3;
      tail.connect(tap);
      tail = filter('lowpass', 2400 - i * 440, -3);
      tap.connect(tail);
      const pan = ctx.createStereoPanner();
      pan.pan.value = i % 2 ? -0.42 : 0.42;
      tail.connect(pan);
      pan.connect(gain(0.69 * 0.55 ** i, pads));
    }
    // Open voicing, with the third on top. The two libraries store their
    // roots in different octaves, so put both in the same register.
    const third = scale.includes(3) ? 3 : 4;
    const seventh = scale.includes(10) ? 10 : 11;
    const notes = [0, 7, seventh, 12 + third];
    notes.forEach((n, i) =>
      tone('dub', 48 + (root % 12) + n, t, chord, {
        vel: 0.78 - i * 0.05,
        dur: 0.11,
        open: 0.57,
        send: 0,
      }),
    );
  };

  // Drive the fill from actual sixteenths, including across jumps or tempo
  // changes. The scheduler reaches the downbeat in time to fade into it.
  const fills = new Map();
  const startFill = (name, start, count) => {
    const bus = gain(1, pads);
    const sweep = name === 'riser';
    const color = sweep ? filter('bandpass', 430, 0.9, bus) : filter('lowpass', 3000, -3, bus);
    let noise;
    if (sweep) {
      noise = ctx.createBufferSource();
      noise.buffer = kit.noise;
      noise.loop = true;
      noise.connect(color);
      noise.start(start);
      bus.gain.setValueAtTime(0, start);
    }
    const end = (t, interrupted = false) => {
      if (interrupted) bus.gain.cancelAndHoldAtTime(t - 0.024);
      else bus.gain.linearRampToValueAtTime(sweep ? 0.29 : 1, t - 0.024);
      bus.gain.linearRampToValueAtTime(0, t);
      noise?.stop(t);
      fills.delete(name);
    };
    let i = 0;
    const advance = (t, step) => {
      if (i === count) return end(t);
      const left = count - i;
      const x = i / count;
      i += 1;
      if (sweep) {
        color.frequency.exponentialRampToValueAtTime(430 * 15 ** x, t);
        bus.gain.linearRampToValueAtTime(0.29 * x ** 1.15, t);
      } else {
        color.frequency.linearRampToValueAtTime(2700 + x * 5900, t);
        const vol = 0.12 + 0.21 * x;
        const rate = 0.92 + 0.27 * x;
        play(kit.roll, t, vol * (left % 2 ? 0.72 : 1), color, { rate, pan: -0.12 });
        if (left <= 4) play(kit.roll, t + step / 2, vol * 0.6, color, { rate: rate * 1.04, pan: 0.14 });
      }
    };
    return { advance, end };
  };

  // st.next is beyond the live lookahead. Keep the already scheduled steps
  // so a press can still land on the very next sixteenth.
  const grid = [];
  const onStep = (t, step) => {
    const length = step.long / 16;
    grid.push({ t, s: step.s, length, track: step.deck === null ? TRACKS[step.track] : set.tracks[step.deck] });
    if (grid.length > 4) grid.shift();
    const now = grid.at(-1);
    for (const fill of fills.values()) fill.advance(t, length);
    if (gated) chop(now);
    for (const [name, { fits, fire }] of waiting) {
      if (!fits(step.s)) continue;
      waiting.delete(name);
      fire(now);
    }
    reportStep(t, step);
  };

  // Effects wait for the next place in the bar where they belong, also among the steps already scheduled.
  const waiting = new Map();
  const beat = (s) => s % 4 === 0;
  const one = (s) => s === 0;
  const FITS = { crash: one, impact: one, clap: (s) => s === 4 || s === 12, stab: (s) => [0, 6, 10].includes(s), roll: beat, riser: beat };
  const whenFit = (name, fits, fire) => {
    const now = ctx.currentTime;
    if (!st.playing) return fire({ t: now, s: 0, length: 15 / st.bpm, track: st.deck ? set.tracks[st.deck.i] : TRACKS[st.track] });
    const p = grid.find((x) => x.t >= now && fits(x.s));
    if (p) fire(p);
    else waiting.set(name, { fits, fire });
  };
  // Holding starts on a beat. Letting go again before that leaves everything as it was.
  const holds = {};
  const applied = {};
  const hold = (name, on, until, apply) => {
    applied[name] = apply;
    const was = holds[name] ?? false;
    waiting.delete(name);
    if (was !== on)
      whenFit(name, on ? beat : until, ({ t }) => {
        holds[name] = on;
        apply(on, t);
      });
  };
  // Ends everything that is held, runs or waits.
  const letGo = (t) => {
    waiting.clear();
    for (const fill of fills.values()) fill.end(t, true);
    for (const name of Object.keys(holds)) {
      if (!holds[name]) continue;
      holds[name] = false;
      applied[name](false, t);
    }
  };
  let gated = false;
  const chop = ({ t, length }) => {
    gate.gain.setTargetAtTime(1, t, 0.002);
    gate.gain.setTargetAtTime(0.04, t + length * 0.5, 0.006);
  };

  const hit = (name) =>
    whenFit(name, FITS[name], ({ t, s, track, length }) => {
      if (name === 'roll' || name === 'riser') {
        if (fills.has(name)) return;
        // Late in a bar it takes in the following one too, for at least eight strokes.
        const count = (s <= 8 ? 16 : 32) - s;
        const fill = startFill(name, t, count);
        if (st.playing) {
          fills.set(name, fill);
          for (const p of grid) if (p.t >= t) fill.advance(p.t, p.length);
        } else {
          for (let i = 0; i <= count; i++) fill.advance(t + i * length, length);
        }
      } else if (name === 'stab') stab(t, track, length);
      else if (name === 'crash') play(kit.crash, t, 0.39, pads, { rev: 0.3 });
      else if (name === 'impact') play(kit.impact, t, 0.28, pads, { rev: 0.28 });
      else if (name === 'clap') {
        play(kit.hands, t, 0.32, pads, { rev: 0.23, dly: 0.16, pan: -0.2 });
        play(kit.clap, t + 0.009, 0.2, pads, { rate: 1.09, pan: 0.3 });
      }
      onHit(t, name);
    });

  const duck = (t, depth, len) => {
    for (const [param, d] of [
      [music.gain, depth],
      [rumbleDuck.gain, 0.03],
    ]) {
      param.setTargetAtTime(d, t, 0.004);
      param.setTargetAtTime(1, t + len * 0.3, len * 0.24);
    }
  };

  // Transport state. `step` counts sixteenths within the current section.
  const st = {
    playing: false,
    track: 0,
    section: 'intro',
    step: 0,
    bpm: 138,
    target: 138,
    next: 0,
    auto: true,
    journey: 0,
    bars: 0,
    queueSection: null,
    queueTrack: null,
    midnight: null,
    phase: null,
    pass: 0,
    deck: null,
    queueDeck: null,
    queuePart: null,
    queueFrom: null, // the recording whose part was chosen
    resume: 0,
    seek: null,
    mix: null,
    now: false,
    back: false,
    handOver: false, // a choice or a jump led into the outro, so the next track is due
    run: 0, // counts the starts, so that a late report of an old ending is recognised
    chain: false, // a recording that plays instead of the synths
  };
  const user = { filter: 0, space: 0 };
  let ending = null; // bars played of the ending, or -1 while it waits for its phrase
  let rand = dsp.rng(2027);

  let drumTrack = null; // whose drums sound during a transition
  let plain = false;
  let topsOnly = false;
  const kickAt = (t, vol = 1, track = drumTrack ?? st.track) => {
    if (topsOnly) return;
    play(kit.kicks[track], t, 0.82 * vol, layers.kick);
    play(kit.kicks[track], t, 0.5 * vol, rumbleConv);
    duck(t, 0.28, 60 / st.bpm);
    onHit(t, 'kick');
  };

  const setSpace = (t) => {
    // Ignore small differences between measured bars. Switch taps while muted:
    // ramping the delay time would bend the pitch of everything in the buffer.
    const moving = st.deck || st.mix || st.bpm !== st.target;
    if (Math.abs(st.bpm - echoBpm) < (moving ? 1.5 : 0.5)) return;
    echoBpm = Math.round(st.bpm);
    const g = delayOut.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1, t);
    g.linearRampToValueAtTime(0, t + 0.012);
    delay.delayTime.setValueAtTime(45 / echoBpm, t + 0.015);
    g.setValueAtTime(0, t + 0.02);
    g.linearRampToValueAtTime(1, t + 0.045);
  };

  // The playing track as its first or its second half has it
  const playing = () => HALVES[st.track][st.journey >= HALF ? 1 : 0];

  const enter = (section, t, passed = 0) => {
    calm(t);
    st.section = section;
    st.step = 0;
    st.bars = SECTIONS[section] ? barsOf(st.journey) : 16;
    if (section === 'wait') st.bars = Math.max(1, Math.ceil((st.midnight - 32 - t) / 2 - 0.01));
    const T = playing();
    const len = (60 / st.bpm) * 4;
    const level = T.level?.[section] ?? { intro: 0.66, groove: 0.7, outro: 0.68 }[section] ?? 0.8;
    pre.gain.setTargetAtTime(level, t, 0.004);
    autoHP.frequency.cancelScheduledValues(t);
    autoHP.frequency.setTargetAtTime(10, t, 0.003);
    rumbleGain.gain.setTargetAtTime(['intro', 'groove', 'drop', 'outro'].includes(section) ? T.rumble * 0.5 : 0, t, 0.05);
    if (section === 'drop') {
      play(kit.impact, t, 0.4, fx);
      play(kit.crash, t, 0.34, fx, { rev: 0.2 });
    }
    if (section === 'groove') play(kit.crash, t, 0.22, fx);
    if (section === 'break') {
      play(kit.impact, t, 0.35, fx, { rev: 0.4 });
      fall(t, 3);
    }
    if (section === 'build') {
      riser(t, len * (8 - passed));
      autoHP.frequency.setValueAtTime(20 * 13 ** (passed / 8), t);
      autoHP.frequency.exponentialRampToValueAtTime(260, t + len * (7.9 - passed));
    }
    if (section === 'countdown') {
      const start = Math.max(t, st.midnight - 16);
      const duration = st.midnight - start - 0.45;
      if (duration > 0.1) riser(start, duration);
    }
  };

  const setTrack = (i, t) => {
    st.track = i;
    for (const id of Object.keys(mutes)) mutes[id] = false;
    applyMutes();
    st.target = TRACKS[i].bpm;
    rand = dsp.rng(2027 + i * 31 + st.pass * 997);
    setSpace(t);
  };

  // Brightness of the synths: it rises through a section so nothing stands still.
  const openness = (bar) => {
    const x = clamp(bar / st.bars, 0, 1);
    const wave = 0.1 * Math.sin((bar / 8) * Math.PI * 2);
    return { intro: 0.2, groove: 0.2 + 0.35 * x, break: 0.15 + 0.35 * x, build: 0.3 + 0.7 * x, drop: 0.62 + 0.2 * x + wave, outro: 0.3, wait: 0.2, countdown: 0.2 + 0.7 * x }[st.section];
  };

  // Each digit selects one bar of a part. Dots leave space for the other parts.
  const rowAt = (part, sec, bar) => {
    const reprise = sec === 'drop' && st.journey === JOURNEY.lastIndexOf('drop');
    const order = (reprise && part.order?.reprise) || part.order?.[sec];
    if (!order) return at(part.rows, bar);
    const i = at(order, sec === 'groove' && bar >= 16 ? bar - 8 : bar); // the last third of a groove repeats the second
    return i === '.' ? null : part.rows[Number(i)];
  };

  const drums = (T, sec, bar, s, t, d6) => {
    const inDrop = sec === 'drop';
    const lastBar = (bar % 8 === 7 && sec !== 'intro') || bar === st.bars - 1;
    const fill = lastBar && !T.fills && !plain ? 1 + (((bar >> 3) + st.track + st.pass) % 4) : 0;
    const swing = s % 2 ? T.swing * d6 : 0;
    const human = () => 0.88 + rand() * 0.24;
    const cut = fill && s >= 8 && fill !== 3;

    // Kick
    const broken = T.kicks ? rowAt(T.kicks, sec, bar) : (sec === 'groove' || (inDrop && bar % 16 < 8)) && T.brokenGroove;
    if (!cut) {
      if (broken || T.kicks) {
        if (broken?.[s] > '0') kickAt(t + (T.kicks ? swing : 0), broken[s] / 9);
      } else if (s % 4 === 0) kickAt(t);
    } else if (fill === 1 && s === 8) kickAt(t);
    if (fill === 3 && s >= 12) kickAt(t, 0.55 + (s - 12) * 0.12);

    // Hi-hats
    const c = at(T.hats.c, bar)[s];
    if (c > '0' && !(sec === 'intro' && bar < 2)) play(s % 8 === 7 ? kit.hatC2 : kit.hatC, t + swing, 0.3 * (c / 9) * human(), layers.hats, { pan: 0.15 });
    const o = at(T.hats.o, bar)[s];
    if (o > '0' && !(sec === 'intro' && bar < 4) && !cut) play(kit.hatO, t + swing, 0.3 * (o / 9), layers.hats, { pan: -0.1 });
    const r = at(T.hats.r, bar)[s];
    if (r > '0' && ((inDrop && bar >= 8) || (sec === 'groove' && bar >= 12)) && !cut) play(kit.ride, t + swing, 0.17 * (r / 9) * human(), layers.hats, { pan: 0.3 });

    // Clap and percussion
    const cl = at(T.clap, bar)[s];
    if (cl > '0' && (sec === 'groove' ? bar >= 4 : inDrop)) play(kit.clap, t, 0.31 * (cl / 9), layers.perc, { rev: 0.12 });
    if (!(sec === 'intro' && bar < 4)) {
      for (const [name, rows, pan] of T.perc) {
        const row = Array.isArray(rows) ? at(rows, bar) : rows;
        if (row[s] > '0') play(kit[name], t + swing, 0.34 * (row[s] / 9) * human(), layers.perc, { pan, rev: 0.1, dly: name === 'rim' ? 0.12 : 0.04, rate: name === 'tom' && s > 10 ? 1.25 : 1 });
      }
    }
    if (lastBar && T.fills && !plain) {
      const [name, row] = at(T.fills, (bar >> 3) + st.journey);
      if (row[s] > '0') play(kit[name], t + swing, 0.36 * (row[s] / 9), layers.perc, { rate: 1.4 - (s - 8) * 0.075, rev: 0.25, dly: 0.17, pan: (s - 12) / 8 });
    }
    if (fill) {
      if ((fill === 1 || fill === 4) && s >= 10) play(kit.snare, t, 0.2 + (s - 10) * 0.05, layers.perc, { rev: 0.1 });
      if (fill === 2 && s >= 8 && s % 2 === 0) play(kit.tom, t, 0.5, layers.perc, { rate: 1.6 - (s - 8) * 0.1, pan: (s - 11) / 6, rev: 0.15 });
      if (fill === 4 && s === 12) play(kit.clang, t, 0.3, layers.perc, { rev: 0.4, dly: 0.4 });
    }

    // Breakbeat
    if (T.brk && !topsOnly && (sec === 'groove' || inDrop) && !(cut && fill !== 1)) {
      const h = at(T.brk, bar)[s];
      const v = { K: ['bkick', 0.55], S: ['snare', 0.38], s: ['ghost', 0.22], h: ['hatC2', 0.22] }[h];
      if (v) play(kit[v[0]], t + swing, v[1] * human(), layers.brk, { rate: h === 'S' ? 1.05 : 1, rev: 0.06 });
      if (h === 'S' && broken) duck(t, 0.55, d6 * 3);
    }
  };

  const harmony = (src, bar) => {
    const len = src.bars ?? 1;
    return src.chords[Math.floor(bar / len) % src.chords.length];
  };

  const tonal = (T, sec, bar, s, t, d6) => {
    const inDrop = sec === 'drop';
    const open = openness(bar + s / 16);
    const on = (id) => (T.layers?.[sec] ?? SECTIONS[sec]?.layers ?? ['pad']).includes(id);
    const cut = bar % 8 === 7 && s >= 12 && (inDrop || (sec === 'build' && T.bridge));
    const swung = t + (s % 2 ? T.swing * d6 : 0);

    if (T.bass && on('bass') && !(sec === 'intro' && bar < 4) && !cut) {
      const n = at(notes(at(T.bass.rows, bar)), s);
      if (n) {
        let m = T.root + T.bass.oct + n.n + (T.bass.follow ? harmony(T.stab, bar)[0] : 0);
        if (m > T.root + T.bass.oct + 7 && T.bass.follow) m -= 12;
        tone(T.bass.sound, m, T.bass.swing ? swung : t, layers.bass, {
          dur: d6 * (n.steps || 0.8),
          from: n.slide ? T.root + T.bass.oct : undefined,
          vel: n.acc ? 0.95 : 0.72,
          open: 0.25 + open * 0.55,
        });
      }
    }

    for (const q of [T.seq, T.hook]) {
      if (!q || cut || (q === T.hook ? !q.order[sec] : !on('seq'))) continue;
      const pos = bar * 16 + s;
      let pattern;
      if (q.order) pattern = rowAt(q, sec, bar);
      else if (!(sec === 'groove' && bar < 4) && !(sec === 'break' && bar >= 4 && bar < 6)) {
        pattern = at(q.rows, inDrop || sec === 'groove' ? bar >> 1 : 0);
      }
      const row = pattern && notes(pattern);
      const n = row?.[pos % q.len];
      if (n) {
        const prev = row[(pos - 1 + q.len) % q.len];
        const m = T.root + q.oct + n.n;
        const v = q.vel ?? { acid: 0.75, hoover: 0.62, pluck: 0.75, organ: 0.85 }[q.sound] ?? 0.7;
        const sweep = q.sweep ? q.sweep * Math.sin((pos * Math.PI) / 32) : 0;
        tone(q.sound, m, q.order ? swung : t, q === T.hook ? layers.hook : layers.seq, {
          dur: d6 * (n.steps || (n.slide ? 1.05 : q.sound === 'hoover' ? 1.7 : 0.7)),
          vel: v * (n.acc ? 1.2 : 0.85),
          open: Math.max(0, open + sweep),
          pan: (q.pan ?? (q.sound === 'pluck' ? 0.35 : 0)) * Math.sin(pos * 0.7),
          from: n.slide && prev ? T.root + q.oct + prev.n : undefined,
        });
      }
    }

    if (on('stab') && (T.stab.order || sec !== 'groove' || bar >= 8) && !cut) {
      const v = rowAt(T.stab, sec, bar)?.[s];
      if (v > '0') {
        const chord = harmony(T.stab, bar);
        for (const c of chord)
          tone(T.stab.sound, T.root + T.stab.oct + 12 + c, t, layers.stab, {
            dur: d6 * (T.stab.steps ?? 1),
            vel: (v / 9) * (inDrop ? 0.62 : 0.5),
            open: open * 0.95,
            send: sec === 'break' ? 1.3 : 0.7,
          });
      }
    }

    if (on('pad') && s === 0) {
      const counting = sec === 'countdown';
      const p = counting ? T.countdown : T.pad;
      if (bar % p.bars || (inDrop && p.drop && at(p.drop, bar / p.bars) === '.')) return;
      const end = (counting || (sec === 'build' && T.bridge)) && bar + p.bars === st.bars;
      const duration = d6 * 16 * p.bars - (end ? 1.15 : 0);
      pad(harmony(p, bar), T.root + p.oct + (sec === 'wait' ? 0 : 12), t, duration, inDrop ? 0.25 : open, p.vol);
    }
  };

  const bridge = (T, sec, bar, s, t) => {
    const v = rowAt(T.bridge, sec, bar)?.[s];
    if (!(v > '0')) return;
    const build = sec === 'build';
    play(kit[T.bridge.sound], t + (s % 2 ? (T.swing * 15) / st.bpm : 0), 0.32 * (v / 9), layers.perc, {
      rate: build ? 0.84 + (0.5 * (bar + s / 16)) / st.bars : 0.84,
      rev: 0.35,
      dly: build ? 0.08 : 0.26,
    });
  };

  const roll = (T, bar, s, t, total) => {
    const left = total - bar;
    if (left > (T.roll ?? total)) {
      if (s % 4 === 0) kickAt(t, 0.75);
      return;
    }
    if (T.bridge) return;
    const every = left > 4 ? 4 : left > 2 ? 2 : 1;
    if (left === 1 && s >= 12) return;
    if (s % every === 0) play(kit.snare, t, 0.1 + 0.26 * ((bar + s / 16) / total), layers.perc, { rate: 0.95 + 0.25 * ((bar + s / 16) / total), rev: 0.12 });
    if (left > 4 && s % 4 === 0) kickAt(t, 0.7);
  };

  // The countdown runs at 120 bpm, where one second is exactly two beats.
  const countdown = (bar, s, t) => {
    const pos = bar * 16 + s;
    const left = (256 - pos) / 8;
    if (left > 10) {
      if (s % 4 === 0) kickAt(t, 0.35 + bar * 0.03);
      if (s % 8 === 0) play(kit.rim, t, 0.2, fx, { rev: 0.4 });
    } else if (Number.isInteger(left)) {
      // The drum carries across the room, the short strike marks its exact onset.
      play(kit.doum, t, 0.66, fx, { rate: 0.84, rev: 0.17 });
      play(kit.tick, t, 0.4, fx, { rev: 0.18 });
      onHit(t, 'count', left);
    }
    if (bar >= 8 && pos < 248) {
      const every = bar < 12 ? 4 : bar < 14 ? 2 : 1;
      if (s % every === 0 && !Number.isInteger(left)) play(kit.ghost, t, 0.06 + 0.016 * (bar - 8), layers.perc, { rate: 0.9 + (bar - 8) * 0.08, rev: 0.15 });
    }
  };

  const midnightHit = (t) => {
    // Start at the burst so the launch whistles don't cover the chord.
    for (let i = 0; i < 3; i++) play(kit[`fire${i + 1}`], t + 0.4 + i * 0.82, 0.2, fx, { offset: 0.75, pan: i % 2 ? 0.7 : -0.6, rev: 0.4 });
    play(kit.bell, t, 0.27, fx, { rev: 0.4 });
    onHit(t, 'midnight');
  };

  const scheduleStep = (t) => {
    const T = playing();
    const s = st.step % 16;
    const bar = st.step >> 4;
    if (T.bridge?.order[st.section] && !st.mix) bridge(T, st.section, bar, s, t);
    const d6 = 60 / st.bpm / 4;
    if (['intro', 'groove', 'drop', 'outro'].includes(st.section)) {
      if (!st.mix) drums(T, st.section, bar, s, t, d6);
      else if (st.mix.n < SWAP * 2) mixDrums(T, st.section, bar, s, t, d6, st.mix.n >= SWAP);
    }
    if (!st.mix && st.section === 'build') roll(T, bar, s, t, st.bars);
    if (st.section === 'countdown' && st.phase) countdown(bar, s, t);
    if (st.section === 'drop' && bar && bar % 8 === 0 && s === 0) play(kit.crash, t, 0.22, fx);
    if (st.section !== 'mix') {
      tonal(T, st.section, bar, s, t, d6);
      onStep(t, { ...st, bar, s, deck: null, at: bar, long: 240 / st.bpm });
    }
    if (st.mix) mixStep(t, s, d6);
  };

  let set = null;

  // Transitions take eight bars and work like a DJ's. First the new track's drums come in without
  // their low end over the old track. After two bars the kicks change over and the old drums leave.
  // The old melody goes last, into an echo. When the tempos differ, the new drums then slide to
  // their own tempo alone, and they lead straight into the place where the new track enters.
  const MIX = 8;
  const SWAP = 2;
  const startMix = (to, t) => {
    const next = to.deck !== undefined ? set.lead(to.deck).tempo : TRACKS[to.track].bpm;
    const apart = Math.abs(next / st.bpm - 1);
    st.mix = { ...to, n: 0, beats: 0, from: st.bpm, next, over: apart < 0.012 ? MIX : apart < 0.035 ? 6 : 4, drums: null };
    st.queueDeck = null;
    st.queueTrack = null;
    st.queueSection = null;
    st.handOver = false;
    if (st.deck) st.resume = (st.deck.i + 1) % set.tracks.length;
    if (to.deck !== undefined) {
      st.mix.drums = set.drumsOnly(to.deck, t, (480 / st.bpm) * 0.95);
      prune();
    } else pre.gain.setTargetAtTime(0.6, t, 0.01);
  };
  const endMix = (t, landed) => {
    if (landed && st.mix.drums?.tail) st.mix.drums.fadeInto(t, set.barLength(st.mix.deck, set.tracks[st.mix.deck].entry));
    else st.mix?.drums?.end(t);
    st.mix = null;
  };
  // Tempo at a beat of the transition
  const mixBpm = ({ from, next, over }, beat) => {
    const x = clamp((beat - over * 4 + 1) / ((MIX - over) * 4 - 2), 0, 1);
    return over < MIX ? from + (next - from) * x * x * (3 - 2 * x) : from;
  };
  // Runs at every bar line of a transition; true means that the bar has been dealt with.
  const mixBar = (t) => {
    const { mix } = st;
    mix.n += 1;
    const { n, over } = mix;
    const bar = 240 / st.bpm;
    if (n >= MIX) {
      endMix(t, n === MIX);
      if (mix.deck !== undefined) {
        play(kit.crash, t, 0.14, fx, { rev: 0.2 });
        enterDeck(mix.deck, t, set.tracks[mix.deck].entry);
      } else {
        if (st.deck) leaveDeck(t, 0.02);
        setTrack(mix.track, t);
        st.bpm = st.target;
        st.journey = JOURNEY.indexOf('groove');
        enter('groove', t);
        st.step = 4 * 16; // the drums have been playing its first bars already
      }
      return true;
    }
    if (n === SWAP) {
      if (st.deck) set.thinOut(t, bar * 2);
      mix.drums?.open(t);
      rumbleGain.gain.setTargetAtTime(mix.deck !== undefined ? 0 : TRACKS[mix.track].rumble * 0.4, t, 0.02);
    }
    if (st.deck && n === over - 2) set.fadeOut('melody', t, bar * 1.98, delayIn);
    if (st.deck && n === over - 1) set.fadeOut('bass', t, bar * 0.98);
    if (n === (over < MIX ? MIX - 2 : MIX - 1)) {
      let length = 0;
      for (let k = n * 4; k < MIX * 4; k++) length += 60 / mixBpm(mix, k);
      riser(t, length, 0.1);
    }
    if (n === over) {
      if (st.deck) leaveDeck(t, 0.02);
      st.section = 'mix';
      st.step = 0;
      st.bars = MIX - over;
    }
    return st.section === 'mix';
  };
  // Runs at every sixteenth of a transition.
  const mixStep = (t, s, length) => {
    const { mix } = st;
    if (s % 4 === 0) {
      if (st.section === 'mix') {
        st.bpm = mixBpm(mix, mix.beats);
        st.target = st.bpm;
        length = 60 / st.bpm / 4;
        setSpace(t);
      }
      mix.drums?.speed(mix.drums.beat(mix.beats) / (length * 4), t);
      mix.beats += 1;
      if (mix.deck !== undefined) onHit(t, 'kick');
    }
    if (mix.track !== undefined) mixDrums(TRACKS[mix.track], 'groove', 4 + mix.n, s, t, length, mix.n < SWAP);
    if (st.section === 'mix') {
      const at = mix.n - MIX;
      const shown = mix.deck !== undefined ? { deck: mix.deck, at: set.tracks[mix.deck].entry + at } : { deck: null, track: mix.track, at: SECTIONS.intro.bars + 4 + at };
      onStep(t, { ...st, ...shown, bar: st.step >> 4, s, long: 240 / st.bpm });
    }
  };
  // Drums of a synth track without its fills, and on request without kick and breakbeat.
  const mixDrums = (T, section, bar, s, t, length, tops) => {
    drumTrack = TRACKS.findIndex(({ name }) => name === T.name);
    plain = true;
    topsOnly = tops;
    drums(T, section, bar, s, t, length);
    drumTrack = null;
    plain = false;
    topsOnly = false;
  };

  const enterDeck = (i, t, bar = 0) => {
    calm(t);
    set.play(i, bar, t);
    st.deck = { i, bar, loop: bar };
    st.section = 'deck';
    st.resume = i;
    if (st.queueDeck === i) st.queueDeck = null;
    st.step = 0;
    autoHP.frequency.cancelScheduledValues(t);
    autoHP.frequency.setTargetAtTime(10, t, 0.003);
    rumbleGain.gain.setTargetAtTime(0, t, 0.03);
    stock(i);
  };
  // Only the recordings that play, come next or are chosen stay in memory.
  const prune = () => set.keep(st.deck?.i, st.deck && (st.deck.i + 1) % set.tracks.length, st.mix?.deck, st.queueDeck, st.resume);
  const stock = (i) => {
    prune();
    set.load((i + 1) % set.tracks.length).catch(() => {});
  };

  const leaveDeck = (t, fade) => {
    set.release(t, fade);
    st.deck = null;
  };

  // The ending: at a phrase the last eight bars begin, they thin out, and a struck chord rings on alone.
  const thin = (t, bars, length) => {
    autoHP.frequency.setValueAtTime(20, t);
    autoHP.frequency.exponentialRampToValueAtTime(260, t + bars * length);
    riser(t + (bars - 2) * length, 2 * length, 0.12);
  };
  const lastHit = (t) => {
    const { root, scale } = st.deck ? set.tracks[st.deck.i] : TRACKS[st.track];
    if (st.deck) leaveDeck(t, 0.02);
    ending = null;
    st.queueSection = null;
    st.playing = false;
    st.section = 'groove';
    letGo(t);
    calm(t);
    autoHP.frequency.cancelScheduledValues(t);
    autoHP.frequency.setTargetAtTime(10, t, 0.003);
    rumbleGain.gain.setTargetAtTime(0, t, 0.03);
    play(kit.impact, t, 0.5, pads, { rev: 0.5 });
    play(kit.crash, t, 0.3, pads, { rev: 0.5 });
    const third = scale.includes(3) ? 3 : 4;
    [0, 7, 12, 12 + third, 19].forEach((n, i) => tone('air', 36 + (root % 12) + n, t, pads, { dur: 2.6, vel: 0.8 - i * 0.08, open: 0.5 }));
    onHit(t, 'end', st.run);
  };
  const dropEnding = (t) => {
    if (ending > 0 || (ending === 0 && !st.deck)) {
      autoHP.frequency.cancelScheduledValues(t);
      autoHP.frequency.setTargetAtTime(10, t, 0.02);
    }
    if (ending > 0 && st.deck) st.deck.led = true; // its stems come back at the next bar
    ending = null;
  };

  // The chosen part, unless another track has taken over since: then only its kind counts.
  const wantedPart = () => (st.queueFrom === (st.deck?.i ?? null) ? st.queuePart : null);

  const deckBar = (t) => {
    const { deck, mix } = st;
    const count = set.barCount(deck.i);
    const before = set.partAt(deck.i, deck.bar).part;
    let bar = deck.bar + 1;
    if (st.queueSection && set.find(deck.i, st.queueSection, deck.bar) === null) {
      st.queueSection = null;
      st.now = false;
    }
    const dropped = deck.led && !st.queueSection; // taken back after the stems had begun to leave
    const jump = (b) => {
      set.play(deck.i, b, t);
      deck.loop = b;
      if (mix?.n >= SWAP) set.fadeOut('drums', t, 0.005);
      return b;
    };
    const phrase = (b) => (b - set.partAt(deck.i, b).from) % 4 === 0 || set.partAt(deck.i, b).from === b;
    if (mix) {
      // The track must not run out during its last bars, so it steps back before they begin.
      if (!mix.n && bar + mix.over > count) bar = jump(Math.max(0, bar - 4 * Math.ceil((bar + mix.over - count) / 4)));
      else if (bar >= count) bar = jump(Math.max(0, count - MIX));
    } else if (ending !== null && (ending >= 0 || phrase(bar) || bar >= count)) {
      ending += 1;
      if (!ending && bar + MIX > count) bar = jump(Math.max(0, bar - 4 * Math.ceil((bar + MIX - count) / 4)));
      if (ending >= MIX) return lastHit(t);
      const length = set.barLength(deck.i, bar);
      if (ending === 2) set.fadeOut('melody', t, length * 5.9, delayIn);
      if (ending === 4) thin(t, 4, length);
    } else if (st.queueSection && (st.now || deck.led || phrase(bar))) {
      const to = st.queueSection;
      const b = wantedPart() ?? set.find(deck.i, to, deck.bar);
      st.queueSection = null;
      st.now = false;
      deck.led = false;
      bar = jump(b);
      if (to === 'break') {
        play(kit.impact, t, 0.25, fx, { rev: 0.4 });
        fall(t, 2.5);
      } else play(kit.crash, t, to === 'drop' ? 0.26 : 0.16, fx, { rev: 0.2 });
    } else if (bar >= count) {
      const next = set.tracks[deck.i + 1];
      if (st.auto && st.chain && next?.follows && set.ready(deck.i + 1)) return enterDeck(deck.i + 1, t);
      bar = jump(st.auto && !st.chain ? set.tracks[deck.i].entry : Math.max(0, bar - MIX));
    } else if (st.auto) deck.loop = null;
    else {
      // Otherwise eight bars repeat, but a build-up always runs on into its drop.
      const now = set.partAt(deck.i, bar);
      if (before === 'build' && now.part !== 'build') deck.loop = bar;
      deck.loop ??= bar;
      if (now.part !== 'build' && bar - deck.loop >= set.LOOP) bar = jump(deck.loop);
    }
    if (dropped && !mix?.n) {
      deck.led = false;
      if (bar === deck.bar + 1) set.play(deck.i, bar, t);
    }
    deck.bar = bar;
    st.step = 0;
    // The bar before a jump leads up to it.
    if (st.queueSection && !mix && phrase(bar + 1)) {
      deck.led = true;
      const length = set.barLength(deck.i, bar);
      if (st.queueSection !== 'break') riser(t, length, 0.12);
      if (st.queueSection === 'drop') for (const id of ['drums', 'bass']) set.fadeOut(id, t + length * 0.875, 0.02);
    }
    // Near its end a track hands over to the next, unless the recording runs straight on.
    if (st.auto && st.chain && !mix && !st.queueSection && ending === null && bar === Math.max(0, count - MIX)) {
      const next = deck.i + 1;
      if (next >= set.tracks.length) startMix({ track: 0 }, t);
      else if (!set.tracks[next].follows) {
        if (set.ready(next)) startMix({ deck: next }, t);
        else set.load(next).catch(() => {});
      }
    }
  };

  // Moves to another place without leaving the beat: `st.seek` holds how many bars forward or back.
  const seek = (t) => {
    const by = st.seek;
    st.seek = null;
    if (st.deck) {
      const { deck } = st;
      deck.bar = clamp(deck.bar + by, 0, set.barCount(deck.i) - 1);
      deck.loop = deck.bar;
      deck.led = false;
      set.play(deck.i, deck.bar, t, st.step / 16);
      return;
    }
    const s = st.step % 16;
    let bar = (st.step >> 4) + by;
    let j = st.journey;
    while (bar < 0 && j > 0) bar += barsOf(--j);
    while (j < JOURNEY.length - 1 && bar >= barsOf(j)) bar -= barsOf(j++);
    bar = clamp(bar, 0, barsOf(j) - 1);
    if (j !== st.journey || JOURNEY[j] === 'build') {
      st.journey = j;
      enter(JOURNEY[j], t, Math.min(7.5, bar + s / 16));
    }
    st.handOver = JOURNEY[j] === 'outro';
    st.step = bar * 16 + s;
  };

  // The track after this one. The New Year track waits for midnight, and after the last one the set goes on.
  const following = () => {
    const last = TRACKS.length - 1;
    const track = st.track >= last - 1 ? 0 : st.track + 1;
    if (track === 0) {
      st.pass += 1;
      if (set?.ready(st.resume)) return { deck: st.resume };
    }
    return { track };
  };

  // Decides at each bar line what comes next.
  const barLine = (t) => {
    const bar = st.step >> 4;
    if (st.back) {
      st.back = false;
      if (st.mix && st.section !== 'mix') {
        // Take the transition back: the old track returns in full.
        endMix(t);
        pre.gain.setTargetAtTime(0.8, t, 0.01);
        rumbleGain.gain.setTargetAtTime(st.deck ? 0 : TRACKS[st.track].rumble * 0.5, t, 0.02);
        if (st.deck) {
          const { i, bar: from } = st.deck;
          st.resume = i;
          stock(i);
          deckBar(t);
          if (st.deck?.i === i && st.deck.bar === from + 1) set.play(i, from + 1, t);
          return;
        }
      }
    }
    if (st.phase !== 'wait') {
      if (ending !== null && st.now) {
        st.now = false;
        endMix(t);
        return lastHit(t);
      }
      if (st.queueDeck !== null) set.load(st.queueDeck).catch(() => {}); // again, if it failed
      if (st.chain && !st.deck && st.track >= TRACKS.length - 2) set?.load(st.resume).catch(() => {});
      const deckReady = st.queueDeck !== null && set?.ready(st.queueDeck);
      const skip = st.now && (deckReady || st.queueTrack !== null);
      if (skip) endMix(t);
      else if (st.mix && st.now) st.mix.n = MIX + 1;
      if (skip && deckReady) {
        st.now = false;
        return enterDeck(st.queueDeck, t, set.tracks[st.queueDeck].entry);
      }
      // Another choice replaces a transition only while the old track still plays in full.
      if ((deckReady || st.queueTrack !== null) && !st.now && (!st.mix || st.mix.n < SWAP)) {
        endMix(t);
        startMix(deckReady ? { deck: st.queueDeck } : { track: st.queueTrack }, t);
        return st.deck ? deckBar(t) : undefined;
      }
      if (st.mix) {
        if (mixBar(t)) st.now &&= st.queueSection !== null;
        else if (st.deck) deckBar(t);
        return;
      }
      if (st.deck && st.queueTrack === null) return deckBar(t);
    } else endMix(t);
    st.now &&= st.queueSection !== null;
    if (st.deck) {
      st.resume = (st.deck.i + 1) % set.tracks.length;
      leaveDeck(t, st.phase === 'wait' ? 2 : 0.02);
    }
    if (!st.phase && ['deck', 'mix'].includes(st.section)) st.section = 'groove';
    if (st.phase === 'wait') {
      if (st.section !== 'wait') {
        setTrack(TRACKS.length - 1, t);
        st.bpm = 120;
        st.target = 120;
        setSpace(t);
        enter('wait', t);
        play(kit.impact, t, 0.35, fx, { rev: 0.5 });
        fall(t, 4);
      }
      return;
    }
    if (st.handOver) {
      st.handOver = false;
      if (st.auto && st.chain && st.section === 'outro' && ending === null && !st.queueSection) return startMix(following(), t);
    }
    const done = bar >= st.bars;
    if (ending !== null) {
      if (ending < 0 && (bar % 4 === 0 || done)) {
        ending = 0;
        if (st.section !== 'outro' || done) {
          st.journey = JOURNEY.length - 1;
          enter('outro', t);
        } else ending = bar;
        if (ending === 4) thin(t, 4, 240 / st.bpm);
        return;
      }
      if (ending >= 0) {
        ending += 1;
        if (ending >= MIX) return lastHit(t);
        if (ending === 4) thin(t, 4, 240 / st.bpm);
        return;
      }
    }
    if (st.queueTrack !== null) {
      setTrack(st.queueTrack, t);
      st.queueTrack = null;
      const sec = st.queueSection ?? (['build', 'break'].includes(st.section) ? 'groove' : st.section);
      st.queueSection = null;
      st.journey = JOURNEY.indexOf(sec);
      enter(sec, t);
      return;
    }
    if (st.queueSection && (st.now || bar % 4 === 0)) {
      st.now = false;
      const next = JOURNEY.indexOf(st.queueSection, st.journey + 1);
      st.journey = wantedPart() ?? (next < 0 ? JOURNEY.indexOf(st.queueSection) : next);
      enter(st.queueSection, t);
      st.handOver = st.section === 'outro';
      st.queueSection = null;
      return;
    }
    // The bar before a chosen part leads up to it.
    if (st.queueSection && st.queueSection !== 'break' && st.section !== 'build' && bar % 4 === 3) riser(t, 240 / st.bpm, 0.12);
    if (!done) return;
    if (st.section === 'build') {
      st.journey = JOURNEY.indexOf('drop', st.journey);
      enter('drop', t);
    } else if (st.auto) {
      // A finished track starts over at its groove.
      st.journey = st.journey + 1 < JOURNEY.length ? st.journey + 1 : JOURNEY.indexOf('groove');
      enter(JOURNEY[st.journey], t);
      if (st.chain && st.section === 'outro') startMix(following(), t);
    } else {
      // Otherwise a section repeats until you choose another one.
      st.step = 0;
      if (st.section === 'intro' || st.section === 'break') st.step = 16 * 4;
    }
  };

  // The sixteenth of the countdown, which lasts 32 seconds, that comes at or after st.next
  const joinCount = () => {
    const from = st.midnight - 32;
    st.step = clamp(Math.ceil((st.next - from) * 8 - 1e-6), 0, 256);
    st.next = from + st.step / 8;
  };

  const tick = (until) => {
    while (st.playing && st.next < until) {
      const m = st.midnight;
      if (m !== null && !st.phase && st.next >= m - 92) {
        // Nothing chosen may interrupt the countdown or the drop at midnight.
        st.phase = 'wait';
        st.queueSection = null;
        st.queueTrack = null;
        st.queueDeck = null;
        dropEnding(st.next);
      }
      if (st.phase === 'wait' && st.next >= m - 32 - 1e-6) {
        st.phase = 'count';
        joinCount(); // when armed late, elapsed hits stay out
        const joined = st.step;
        endMix(st.next);
        if (st.deck) leaveDeck(st.next, 0.5);
        st.bpm = 120;
        st.target = 120;
        if (st.track !== TRACKS.length - 1) setTrack(TRACKS.length - 1, st.next);
        st.target = 120;
        setSpace(st.next);
        enter('countdown', st.next);
        st.step = joined;
      }
      if (st.phase === 'count' && st.step >= 256) {
        st.phase = null;
        st.midnight = null;
        const now = Math.max(m, ctx.currentTime + 0.02); // even after the page was blocked, the drop sounds
        st.next = now;
        st.bpm = TRACKS[st.track].bpm;
        st.target = st.bpm;
        st.auto = true;
        setSpace(now);
        st.journey = JOURNEY.lastIndexOf('drop');
        enter('drop', now);
        midnightHit(now);
      } else if (!st.phase && st.step % 16 === 0 && st.step > 0) barLine(st.next);
      else if (st.phase === 'wait' && st.step % 16 === 0) barLine(st.next);
      if (!st.playing) return;
      if (st.seek !== null) st.phase || st.mix ? (st.seek = null) : seek(st.next);
      if (st.deck) {
        const { i, bar } = st.deck;
        const length = set.barLength(i, bar);
        const { part, from } = set.partAt(i, bar);
        const end = set.tracks[i].parts.map(([, b]) => b).filter((b) => b > bar);
        if (st.step === 0) {
          st.bpm = 240 / length;
          st.target = st.bpm;
          setSpace(st.next);
        }
        if (st.step % 4 === 0) onHit(st.next, 'kick');
        onStep(st.next, { ...st, section: part, bar: bar - from, bars: Math.min(set.barCount(i), ...end) - from, s: st.step % 16, deck: i, at: bar, long: length });
        if (st.mix) mixStep(st.next, st.step % 16, length / 16);
        st.next += length / 16;
        st.step += 1;
        continue;
      }
      scheduleStep(st.next);
      if (!st.phase && st.bpm !== st.target) {
        const d = st.target - st.bpm;
        st.bpm = Math.abs(d) < 0.05 ? st.target : st.bpm + clamp(d, -0.12, 0.12);
        if (st.step % 4 === 0) setSpace(st.next);
      }
      let d6 = 60 / st.bpm / 4;
      // Never step past the moment the countdown has to start.
      if (st.phase === 'wait' && st.next + d6 > m - 32) d6 = Math.max(1e-6, m - 32 - st.next);
      st.next += d6;
      st.step += 1;
    }
  };

  const applyFilter = () => {
    const t = ctx.currentTime;
    const x = user.filter; // −1 only bass … 0 neutral … +1 only treble
    djLP.frequency.setTargetAtTime(x < -0.04 ? 20000 * (160 / 20000) ** Math.abs(x) : 20000, t, 0.03);
    djHP.frequency.setTargetAtTime(x > 0.04 ? 20 * (4500 / 20) ** x : 10, t, 0.03);
  };

  let holdKick = false;
  let hardness = 1;
  const mutes = Object.fromEntries(LAYERS.map((l) => [l.id, false]));
  const levels = { drums: 1, bass: 1, melody: 1 };
  const applyMutes = (t = ctx.currentTime) => {
    for (const { id } of LAYERS)
      layers[id].gain.setTargetAtTime(
        mutes[id] || (holdKick && ['kick', 'rumble', 'bass'].includes(id)) ? 0 : levels[CHANNEL[id]] * TRIM[id] * (['kick', 'perc', 'brk', 'hats'].includes(id) ? 0.4 + 0.6 * hardness : 1),
        t,
        0.008,
      );
  };

  return {
    st,
    user,
    mutes,
    waiting,
    holds,
    analyser,
    meters,
    lanes,
    live,
    tick,
    MIX,
    SWAP,
    start(t) {
      setTrack(st.track, t);
      st.bpm = st.target;
      setSpace(t);
      st.next = t;
      st.playing = true;
      st.run += 1;
      pre.gain.cancelScheduledValues(0);
      enter(st.section, t);
    },
    // Asks for the ending. Not during the countdown, which nothing may take away.
    finish() {
      if (ending !== null) return dropEnding(ctx.currentTime);
      if (st.phase) return;
      st.queueSection = null;
      st.queueTrack = null;
      st.queueDeck = null;
      st.now = false;
      ending = -1;
    },
    // Bars left of the ending, more than eight while it waits, or nothing.
    get ending() {
      return ending === null ? null : MIX - ending;
    },
    stop() {
      ending = null;
      endMix(ctx.currentTime);
      st.now = false;
      st.back = false;
      st.playing = false;
      st.phase = null;
      st.queueSection = null;
      st.queueTrack = null;
      st.queueDeck = null;
      if (st.deck) leaveDeck(ctx.currentTime, 0.1);
      if (['deck', 'mix'].includes(st.section)) st.section = 'groove';
      // Fade the ringing sounds out and open up again once they are over.
      const t = ctx.currentTime;
      grid.length = 0;
      letGo(t + 0.03);
      calm(t);
      pre.gain.cancelScheduledValues(t);
      pre.gain.setTargetAtTime(0, t, 0.06);
      pre.gain.setTargetAtTime(0.8, t + 10, 0.1);
      autoHP.frequency.cancelScheduledValues(t);
      autoHP.frequency.setTargetAtTime(10, t, 0.05);
    },
    attachSet(tracks) {
      set = createSet(ctx, deckOut, tracks, meters);
      return set;
    },
    startDeck(i, t) {
      st.next = t;
      st.playing = true;
      st.run += 1;
      pre.gain.cancelScheduledValues(0);
      pre.gain.setTargetAtTime(0.8, t, 0.01);
      enterDeck(i, t);
    },
    // Asking for the same track or part again takes the request back.
    async deck(i) {
      if (st.phase) return;
      if ([st.deck?.i, st.queueDeck, st.mix?.deck].includes(i)) return this.cancel(); // the playing track stays
      dropEnding(ctx.currentTime);
      st.back = false;
      st.now = false;
      st.queueTrack = null;
      st.queueDeck = i;
      prune();
      await set.load(i);
    },
    // `part` picks one of several: its first bar in recording number `from`, its place in JOURNEY otherwise.
    section(name, part = null, from = null) {
      if (st.phase) return;
      const again = st.queueSection === name && st.queuePart === part;
      dropEnding(ctx.currentTime);
      st.queueSection = again ? null : name;
      st.queuePart = again ? null : part;
      st.queueFrom = from;
    },
    // Drops what was asked for. A transition can be taken back while the old track still plays.
    cancel() {
      dropEnding(ctx.currentTime);
      st.queueSection = null;
      st.queueTrack = null;
      st.queueDeck = null;
      st.now = false;
      st.back = Boolean(st.mix);
    },
    // Skips the wait and the transition: what was asked for comes with the next bar.
    hurry() {
      if (this.pending || st.mix) st.now = true;
    },
    // What cancel() would take back: a track, a part, or nothing.
    get pending() {
      return ending !== null || st.queueDeck !== null || st.queueTrack !== null || st.queueSection !== null || (st.mix !== null && st.section !== 'mix' && !st.back);
    },
    // Jumps by whole bars at the next sixteenth.
    seek(bars) {
      if (st.mix || st.phase) return;
      dropEnding(ctx.currentTime);
      st.seek = (st.seek ?? 0) + bars;
    },
    // Level of a mixer channel, 0 to 1.
    level(id, x) {
      levels[id] = x;
      set?.level(id, x);
      applyMutes();
    },
    track(i) {
      if (st.phase) return;
      if ((!st.deck && st.track === i && st.section !== 'mix') || st.queueTrack === i || st.mix?.track === i) return this.cancel();
      dropEnding(ctx.currentTime);
      st.back = false;
      st.now = false;
      st.queueDeck = null;
      st.queueTrack = i;
    },
    // Also corrects the time during the countdown, when the audio clock has stood still.
    armMidnight(time) {
      if (st.phase && Math.abs(time - st.midnight) < 0.1) return;
      st.midnight = time;
      if (st.phase === 'count') joinCount();
    },
    disarm() {
      st.midnight = null;
      if (st.phase) {
        st.phase = null;
        calm(ctx.currentTime);
        st.queueSection = 'drop';
        st.queuePart = null;
        st.now = true;
        st.target = TRACKS[st.track].bpm;
      }
    },
    mute(id) {
      mutes[id] = !mutes[id];
      applyMutes();
    },
    filter(x) {
      user.filter = clamp(x, -1, 1);
      applyFilter();
    },
    space(x) {
      user.space = clamp(x, 0, 1);
      throwSend.gain.setTargetAtTime(user.space * 0.86, ctx.currentTime, 0.012);
    },
    volume(x) {
      out.gain.setTargetAtTime(0.9 * x * x, ctx.currentTime, 0.02);
    },
    liveVolume(x) {
      live.gain.setTargetAtTime(3.6 * x * x, ctx.currentTime, 0.02);
    },
    // 0 is gentle enough to talk over, 1 is the full club sound.
    hardness(x) {
      hardness = x;
      const t = ctx.currentTime;
      bright.gain.setTargetAtTime(-9 * (1 - x), t, 0.05);
      punch.gain.setTargetAtTime(-6 * (1 - x), t, 0.05);
      set?.drums(0.25 + 0.75 * x);
      applyMutes();
    },
    // The kick comes back on the first beat of a bar.
    kick(on) {
      hold('kick', on, one, (x, t) => {
        holdKick = x;
        set?.hold(x, t);
        applyMutes(t);
      });
    },
    // Repeats the last `part` of a bar.
    stutter(on, part = 8) {
      hold('stutter', on, beat, (x, t) => {
        if (x) stutterLine.delayTime.setValueAtTime(240 / st.bpm / part, t);
        for (const g of [stutterIn, stutterDry]) g.gain.setTargetAtTime(x ? 0 : 1, t, 0.004);
        for (const g of [stutterFb, stutterWet]) g.gain.setTargetAtTime(x ? 1 : 0, t, 0.004);
      });
    },
    gate(on) {
      hold('gate', on, beat, (x, t) => {
        gated = x;
        gate.gain.cancelScheduledValues(t);
        gate.gain.setTargetAtTime(1, t, 0.004);
        if (x) for (const p of grid) if (p.t >= t) chop(p);
      });
    },
    hit,
    note: (sound, midi, vel, bend) => tone(sound, midi, ctx.currentTime, live, { vel, open: 0.75, bend }),
  };
};
