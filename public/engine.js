import * as dsp from './dsp.js';
import { createSet } from './set.js';
import { JOURNEY, LAYERS, SECTIONS, TRACKS } from './tracks.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Mix level of each layer, set from measured spectra of test renders.
const TRIM = { kick: 0.86, bass: 0.9, hats: 2.3, perc: 1.55, brk: 1.15, seq: 1.75, stab: 1.75, pad: 1.1 };

// Synth sounds. env is the filter's movement: it jumps to `peak` and falls to `sus` within `fd` seconds.
const SYNTHS = {
  pluck: { osc: [['sawtooth', 0, 0.5], ['square', 6, 0.35], ['sine', -1200, 0.3]], q: 5, base: 260, peak: 3400, fd: 0.13, a: 0.002, d: 0.22, s: 0.12, r: 0.12, gain: 0.3, rev: 0.25, dly: 0.45 },
  organ: { osc: [['sine', 0, 0.6], ['sine', 1200, 0.45], ['sine', 1902, 0.25], ['square', 0, 0.12]], q: 1, base: 900, peak: 2600, fd: 0.12, a: 0.002, d: 0.2, s: 0.45, r: 0.07, gain: 0.34, rev: 0.12, dly: 0.25 },
  hoover: { osc: [['sawtooth', -14, 0.4], ['sawtooth', 13, 0.4], ['square', -1200, 0.35], ['sawtooth', 1207, 0.2]], q: 2, base: 900, peak: 4200, fd: 0.2, a: 0.004, d: 0.3, s: 0.75, r: 0.12, gain: 0.26, rev: 0.22, dly: 0.2, bend: 5, drive: 2.5 },
  saw: { osc: [['sawtooth', -19, 0.2], ['sawtooth', -11, 0.22], ['sawtooth', -4, 0.24], ['sawtooth', 5, 0.24], ['sawtooth', 12, 0.22], ['sawtooth', 20, 0.2], ['sawtooth', -1200, 0.16]], q: 0.8, base: 1800, peak: 8200, fd: 0.3, a: 0.004, d: 0.4, s: 0.75, r: 0.2, gain: 0.3, rev: 0.3, dly: 0.25, wide: 0.7 },
  arp: { osc: [['sawtooth', -7, 0.45], ['sawtooth', 8, 0.45]], q: 3, base: 500, peak: 5200, fd: 0.09, a: 0.002, d: 0.14, s: 0.08, r: 0.08, gain: 0.26, rev: 0.25, dly: 0.35, wide: 0.5 },
  candy: { osc: [['square', 0, 0.35], ['sine', 1200, 0.4], ['sawtooth', 9, 0.18]], q: 2, base: 1400, peak: 4200, fd: 0.08, a: 0.002, d: 0.16, s: 0.35, r: 0.1, gain: 0.19, rev: 0.2, dly: 0.3, bend: -0.5 },
  acid: { osc: [['sawtooth', 0, 0.8]], q: 9, base: 230, peak: 2600, fd: 0.16, a: 0.002, d: 0.3, s: 0.6, r: 0.06, gain: 0.24, rev: 0.12, dly: 0.25, drive: 4 },
  rave: { osc: [['sawtooth', -9, 0.35], ['sawtooth', 9, 0.35], ['square', 1200, 0.15]], q: 2, base: 700, peak: 5600, fd: 0.14, a: 0.002, d: 0.2, s: 0.25, r: 0.12, gain: 0.2, rev: 0.4, dly: 0.35, wide: 0.5 },
  dub: { osc: [['sawtooth', -8, 0.4], ['sawtooth', 8, 0.4]], q: 3.5, base: 320, peak: 1700, fd: 0.16, a: 0.003, d: 0.2, s: 0.12, r: 0.2, gain: 0.24, rev: 0.6, dly: 0.7, wide: 0.6 },
  sub: { osc: [['sine', 0, 0.9], ['triangle', 0, 0.35]], q: 0.7, base: 260, peak: 420, fd: 0.1, a: 0.004, d: 0.2, s: 0.8, r: 0.03, gain: 0.62, drive: 1.6 },
  roll: { osc: [['sawtooth', 0, 0.5], ['square', -5, 0.3], ['sine', 0, 0.55]], q: 4, base: 170, peak: 950, fd: 0.09, a: 0.003, d: 0.12, s: 0.55, r: 0.025, gain: 0.5, drive: 1.6 },
  grit: { osc: [['sawtooth', -6, 0.5], ['sawtooth', 7, 0.5], ['sine', -1200, 0.5]], q: 3, base: 280, peak: 1700, fd: 0.13, a: 0.002, d: 0.2, s: 0.7, r: 0.03, gain: 0.34, drive: 5 },
  donk: { osc: [['sine', 0, 0.9], ['square', 0, 0.22]], q: 3, base: 300, peak: 3800, fd: 0.06, a: 0.001, d: 0.12, s: 0.25, r: 0.04, gain: 0.55, drive: 2.5, bend: 12, bendTime: 0.03 },
  lead: { osc: [['sawtooth', -9, 0.3], ['sawtooth', 9, 0.3], ['sawtooth', 0, 0.3], ['square', 1200, 0.12]], q: 1, base: 2400, peak: 8500, fd: 0.25, a: 0.006, d: 0.3, s: 0.8, r: 0.12, gain: 0.43, rev: 0.35, dly: 0.2, wide: 0.4 },
};
// For playing along: soft sounds that stay behind the track.
Object.assign(SYNTHS, {
  soft: { osc: [['triangle', -4, 0.6], ['sine', 3, 0.5], ['sine', 1200, 0.12]], q: 0.7, base: 900, peak: 2600, fd: 0.25, a: 0.004, d: 0.7, s: 0.3, r: 0.35, gain: 0.3, rev: 0.4, dly: 0.25 },
  glass: { osc: [['sine', 0, 0.6], ['sine', 1200, 0.22], ['sine', 2786, 0.07]], q: 0.7, base: 2200, peak: 5000, fd: 0.2, a: 0.002, d: 0.5, s: 0.08, r: 0.5, gain: 0.42, rev: 0.6, dly: 0.45 },
  air: { osc: [['sawtooth', -10, 0.25], ['sawtooth', 9, 0.25], ['triangle', 0, 0.3]], q: 0.6, base: 700, peak: 1300, fd: 0.9, a: 0.18, d: 0.8, s: 0.8, r: 0.7, gain: 0.55, rev: 0.7, dly: 0.2, wide: 0.6 },
});
export const LEADS = { soft: 'Weich', glass: 'Glas', air: 'Fläche', organ: 'Orgel' };

const parseRow = (row) =>
  row.trim().split(/\s+/).map((x) => (x === '.' ? null : { n: Number.parseInt(x, 10), acc: x.includes('!'), slide: x.includes('~') }));
const rowCache = new Map();
const notes = (row) => rowCache.get(row) ?? rowCache.set(row, parseRow(row)).get(row);
const at = (list, i) => list[i % list.length];

export const CHANNEL = { kick: 'drums', hats: 'drums', perc: 'drums', brk: 'drums', bass: 'bass', seq: 'melody', stab: 'melody', pad: 'melody' };

export const createEngine = (ctx, { onStep = () => {}, onHit = () => {} } = {}) => {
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
  const ceiling = shaper((x) => { const a = Math.abs(x); const k = 0.7; return Math.sign(x) * 0.89 * (a < k ? a : k + (1 - k) * Math.tanh((a - k) / (1 - k))); }, analyser, 'none');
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
  const djHP = filter('highpass', 10, 0.9);
  djHP.connect(stutterDry);
  djHP.connect(stutterIn);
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
  const delayHP = filter('highpass', 350, 0.7, delay);
  const delayIn = gain(1, delayHP);
  const delayLP = filter('lowpass', 3600, 0.7);
  const delayFb = gain(0.48, delayHP);
  delay.connect(delayLP);
  delayLP.connect(delayFb);
  delayLP.connect(gain(0.8, music));
  delayLP.connect(gain(0.25, reverbIn));
  const throwSend = gain(0);
  pre.connect(throwSend);
  throwSend.connect(filter('highpass', 500, 0.7, reverbIn));
  throwSend.connect(delayIn);

  const layers = {};
  for (const { id } of LAYERS) layers[id] = gain(TRIM[id], ['kick', 'hats', 'perc', 'brk'].includes(id) ? pre : music);
  const live = gain(1);
  // Leaves the low end to the track. Past `pre`, so you can play while the sequencer is stopped.
  live.connect(filter('highpass', 190, 0.6, autoHP));
  const fx = gain(1, pre);
  // One meter per channel of the mixer, for the synths and the recordings alike.
  const meters = Object.fromEntries(['drums', 'bass', 'melody', 'live'].map((id) => {
    const m = ctx.createAnalyser();
    m.fftSize = 1024;
    return [id, m];
  }));
  for (const { id } of LAYERS) layers[id].connect(meters[CHANNEL[id]]);
  live.connect(meters.live);
  const deckOut = gain(1, autoHP); // recordings are already mastered, so they skip `pre`
  deckOut.connect(throwSend);
  const voice = gain(1.3, pre);

  // Rumble: the kick through a dark room, distorted, and pushed away while the kick plays.
  const rumbleGain = gain(0, layers.bass);
  const rumbleDuck = gain(1, rumbleGain);
  const rumbleShape = shaper((x) => Math.tanh(3 * x) * 0.6, rumbleDuck);
  const rumbleLP2 = filter('lowpass', 105, 0.8, rumbleShape);
  const rumbleLP = filter('lowpass', 125, 0.8, rumbleLP2);
  const rumbleConv = ctx.createConvolver();
  rumbleConv.normalize = false;
  rumbleConv.buffer = dsp.reverbIR(ctx, { dur: 1.2, decay: 0.26, tone: 500, hp: 28, seed: 9, pre: 0.03 });
  rumbleConv.connect(gain(2.2, rumbleLP));

  const kit = {
    hatC: toBuf(dsp.hat(sr, { decay: 0.026 })), hatC2: toBuf(dsp.hat(sr, { decay: 0.045, seed: 2, hp: 6500 })),
    hatO: toBuf(dsp.hat(sr, { decay: 0.12, k: 1.5, seed: 3, dur: 0.5 })),
    ride: toBuf(dsp.hat(sr, { decay: 0.3, k: 2.3, hp: 4800, mix: 0.75, seed: 4, dur: 1.2 })),
    clap: toBuf(dsp.clap(sr)), snare: toBuf(dsp.snare(sr)), ghost: toBuf(dsp.snare(sr, { f: 210, noise: 0.5, decay: 0.05 })),
    bkick: toBuf(dsp.kick(sr, { f: 62, top: 180, decay: 0.09, drive: 2.4, click: 0.8, tone: 3800 })),
    tom: toBuf(dsp.tom(sr)), rim: toBuf(dsp.rim(sr)), clang: toBuf(dsp.clang(sr)), clangLow: toBuf(dsp.clang(sr, { f: 170, ratio: 2.76, index: 5, decay: 0.16 })),
    crash: toBuf(dsp.crash(sr)), impact: toBuf(dsp.impact(sr)), bell: toBuf(dsp.bell(sr)),
    fire1: toBuf(dsp.firework(sr, 1)), fire2: toBuf(dsp.firework(sr, 2)), fire3: toBuf(dsp.firework(sr, 3)),
    noise: toBuf(Float32Array.from({ length: sr * 2 }, ((r) => () => r() * 2 - 1)(dsp.rng(77)))),
    kicks: TRACKS.map((t) => toBuf(dsp.kick(sr, t.kick))),
  };
  const words = {}; // spoken countdown, set by the app

  const play = (buf, t, vol, dest, { rate = 1, pan = 0, rev = 0, dly = 0 } = {}) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = rate;
    const g = gain(vol);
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
    s.start(t);
    return s;
  };

  const drives = new Map();
  const driveFor = (k) => drives.get(k) ?? drives.set(k, dsp.curve((x) => Math.tanh(k * x) / Math.tanh(k))).get(k);

  // Plays one note. Without `dur` it sounds until the returned stop() is called.
  const tone = (name, midi, t, dest, { dur, vel = 0.8, open = 0.5, pan = 0, from, send = 1, q = 0, bend } = {}) => {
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
    const lp = filter('lowpass', hi, p.q * (1 + q));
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

  const pad = (chord, base, t, dur, bright) => {
    const lp = filter('lowpass', 300, 1.2);
    lp.frequency.setValueAtTime(260 + 300 * bright, t);
    lp.frequency.linearRampToValueAtTime(500 + 3200 * bright, t + dur * 0.6);
    lp.frequency.linearRampToValueAtTime(400 + 1500 * bright, t + dur + 0.5);
    const g = gain(0, layers.pad);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.075, t + Math.min(0.9, dur * 0.3));
    g.gain.setValueAtTime(0.075, t + dur);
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

  const riser = (t, dur) => {
    const s = ctx.createBufferSource();
    s.buffer = kit.noise;
    s.loop = true;
    const bp = filter('bandpass', 400, 1.6);
    bp.frequency.setValueAtTime(350, t);
    bp.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = gain(0, fx);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + dur - 0.03);
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp);
    bp.connect(g);
    g.connect(gain(0.3, reverbIn));
    s.start(t);
    s.stop(t + dur + 0.02);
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

  const siren = (t, dur = 1.7) => {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    const steps = 8;
    for (let i = 0; i < steps; i++) osc.frequency.setValueAtTime(i % 2 ? 660 : 880, t + (i * dur) / steps);
    const lp = filter('lowpass', 2600, 2);
    const g = gain(0, fx);
    g.gain.setValueAtTime(0.1, t);
    g.gain.setValueAtTime(0.1, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0, t + dur);
    osc.connect(lp);
    lp.connect(g);
    g.connect(gain(0.6, delayIn));
    osc.start(t);
    osc.stop(t + dur + 0.01);
  };

  const fireworks = (t, n = 7) => {
    const r = dsp.rng(Math.floor(t * 10) + 5);
    for (let i = 0; i < n; i++) play(kit[`fire${1 + (i % 3)}`], t + i * 0.55 + r() * 0.3, 0.32 + r() * 0.2, fx, { rate: 0.8 + r() * 0.45, pan: r() * 1.6 - 0.8, rev: 0.25 });
  };

  const duck = (t, depth, len) => {
    for (const [param, d] of [[music.gain, depth], [rumbleDuck.gain, 0.03]]) {
      param.setTargetAtTime(d, t, 0.004);
      param.setTargetAtTime(1, t + len * 0.3, len * 0.24);
    }
  };

  // Transport state. `step` counts sixteenths within the current section.
  const st = {
    playing: false, track: 0, section: 'intro', step: 0, bpm: 138, target: 138, next: 0, auto: true, journey: 0,
    bars: 0, queueSection: null, queueTrack: null, midnight: null, phase: null, pass: 0,
    deck: null, queueDeck: null, resume: 0, seek: null, mix: null, now: false, // a recording that plays instead of the synths
  };
  const user = { filter: 0, space: 0 };
  let rand = dsp.rng(2027);

  let drumTrack = null; // whose drums sound during a transition
  const kickAt = (t, vol = 1, track = drumTrack ?? st.track) => {
    play(kit.kicks[track], t, 0.82 * vol, layers.kick);
    play(kit.kicks[track], t, 0.5 * vol, rumbleConv);
    duck(t, 0.28, 60 / st.bpm);
    onHit(t, 'kick');
  };

  const setSpace = (t) => {
    const s6 = 60 / st.bpm / 4;
    delay.delayTime.setTargetAtTime(s6 * 3, t, 0.05);
    stutterLine.delayTime.setTargetAtTime(s6 * 2, t, 0.05);
  };

  const enter = (section, t) => {
    st.section = section;
    st.step = 0;
    st.bars = SECTIONS[section]?.bars ?? 16;
    const T = TRACKS[st.track];
    const len = (60 / st.bpm) * 4;
    pre.gain.setTargetAtTime({ intro: 0.66, groove: 0.7, outro: 0.68 }[section] ?? 0.8, t, 0.004);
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
      riser(t, len * 8);
      autoHP.frequency.setValueAtTime(20, t);
      autoHP.frequency.exponentialRampToValueAtTime(260, t + len * 7.9);
    }
    if (section === 'countdown') riser(t + len * 8, len * 8);
  };

  const setTrack = (i, t) => {
    st.track = i;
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

  const melodyAt = (T, step) => {
    let pos = 0;
    for (const [n, beats] of T.melody) {
      if (pos === step) return { n, beats };
      pos += beats * 4;
      if (pos > step) return null;
    }
    return null;
  };

  const drums = (T, sec, bar, s, t, d6) => {
    const inDrop = sec === 'drop';
    const lastBar = (bar % 8 === 7 && sec !== 'intro') || bar === st.bars - 1;
    const fill = lastBar ? 1 + ((bar >> 3) + st.track + st.pass) % 4 : 0;
    const swing = s % 2 ? T.swing * d6 : 0;
    const human = () => 0.88 + rand() * 0.24;
    const cut = fill && s >= 8 && fill !== 3;

    // Kick
    const broken = T.brokenGroove && (sec === 'groove' || (inDrop && bar % 16 < 8));
    if (!cut) {
      if (broken) {
        if (T.brokenGroove[s] > '0') kickAt(t, T.brokenGroove[s] / 9);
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
      for (const [name, row, pan] of T.perc) if (row[s] > '0') play(kit[name], t + swing, 0.34 * (row[s] / 9) * human(), layers.perc, { pan, rev: 0.1, dly: name === 'rim' ? 0.12 : 0.04, rate: name === 'tom' && s > 10 ? 1.25 : 1 });
    }
    if (fill) {
      if ((fill === 1 || fill === 4) && s >= 10) play(kit.snare, t, 0.2 + (s - 10) * 0.05, layers.perc, { rev: 0.1 });
      if (fill === 2 && s >= 8 && s % 2 === 0) play(kit.tom, t, 0.5, layers.perc, { rate: 1.6 - (s - 8) * 0.1, pan: (s - 11) / 6, rev: 0.15 });
      if (fill === 4 && s === 12) play(kit.clang, t, 0.3, layers.perc, { rev: 0.4, dly: 0.4 });
    }

    // Breakbeat
    if (T.brk && (sec === 'groove' || inDrop) && !(cut && fill !== 1)) {
      const h = at(T.brk, bar)[s];
      const v = { K: ['bkick', 0.55], S: ['snare', 0.38], s: ['ghost', 0.22], h: ['hatC2', 0.22] }[h];
      if (v) play(kit[v[0]], t + swing, v[1] * human(), layers.brk, { rate: h === 'S' ? 1.05 : 1, rev: 0.06 });
      if (h === 'S' && broken) duck(t, 0.55, d6 * 3);
    }
  };

  const harmony = (T, src, bar) => {
    const len = src.bars ?? 1;
    return src.chords[Math.floor(bar / len) % src.chords.length];
  };

  const tonal = (T, sec, bar, s, t, d6) => {
    const inDrop = sec === 'drop';
    const open = openness(bar + s / 16);
    const on = (id) => (SECTIONS[sec]?.layers ?? ['pad']).includes(id);
    const follow = T.stab.bars ? harmony(T, T.stab, bar)[0] : 0;
    const cut = bar % 8 === 7 && s >= 12 && inDrop;

    if (T.bass && on('bass') && st.mix?.n !== OVERLAP - 1 && !(sec === 'intro' && bar < 4) && !cut) {
      const n = at(notes(at(T.bass.rows, bar)), s);
      if (n) {
        let m = T.root + T.bass.oct + n.n + (T.bass.follow ? follow : 0);
        if (m > T.root + T.bass.oct + 7 && T.bass.follow) m -= 12;
        tone(T.bass.sound, m, t, layers.bass, { dur: d6 * 0.8, vel: n.acc ? 0.95 : 0.72, open: 0.25 + open * 0.55 });
      }
    }

    if (T.melody && (inDrop || sec === 'groove' || sec === 'break' || sec === 'build')) {
      const pos = bar * 16 + s;
      const n = melodyAt(T, pos % 256);
      const quiet = !inDrop;
      if (n && !(sec === 'build')) {
        const dur = n.beats * 4 * d6 * 0.92;
        tone(quiet ? 'organ' : 'lead', 60 + n.n, t, layers.seq, { dur, vel: quiet ? 0.65 : 0.95, open: 0.5 + open * 0.4 });
        if (inDrop) tone('lead', 72 + n.n, t, layers.seq, { dur, vel: bar >= 16 ? 0.7 : 0.4, open: 0.6 });
      }
    } else if (T.seq && on('seq') && !(sec === 'groove' && bar < 4) && !(sec === 'break' && bar >= 4 && bar < 6) && !cut) {
      const q = T.seq;
      const pos = bar * 16 + s;
      const row = notes(at(q.rows, inDrop || sec === 'groove' ? bar >> (q.len === 64 ? 2 : 1) : 0));
      const n = row[pos % q.len];
      if (n) {
        const prev = row[(pos - 1 + q.len) % q.len];
        const jump = sec !== 'break' && q.sound === 'acid' && rand() < 0.02 ? 12 : 0;
        const chord = q.chordal && harmony(T, T.stab, bar);
        const m = T.root + q.oct + (chord ? chord[n.n % 4] + 12 * Math.floor(n.n / 4) : n.n) + jump;
        const v = { acid: 0.75, hoover: 0.62, arp: 0.6, candy: 0.8, pluck: 0.75, organ: 0.85 }[q.sound] ?? 0.7;
        tone(q.sound, m, t, layers.seq, {
          dur: d6 * (n.slide ? 1.05 : q.sound === 'hoover' ? 1.7 : 0.7), vel: v * (n.acc ? 1.2 : 0.85), open: q.sound === 'acid' ? open * 1.15 : open,
          pan: q.sound === 'pluck' || q.sound === 'arp' ? 0.35 * Math.sin(pos * 0.7) : 0,
          from: n.slide && prev ? T.root + q.oct + prev.n : undefined, q: q.sound === 'acid' && n.acc ? 0.35 : 0,
        });
      }
    }

    if (on('stab') && !(sec === 'groove' && bar < 8) && !cut) {
      const v = at(T.stab.rows, bar)[s];
      if (v > '0') {
        const chord = harmony(T, T.stab, bar);
        for (const c of chord) tone(T.stab.sound, T.root + T.stab.oct + 12 + c, t, layers.stab, { dur: d6 * (T.stab.sound === 'saw' ? 2.8 : 1), vel: (v / 9) * (inDrop ? 0.62 : 0.5), open: open * 0.95, send: sec === 'break' ? 1.3 : 0.7 });
      }
    }

    if ((on('pad') || sec === 'wait' || sec === 'countdown') && s === 0) {
      const p = T.pad;
      if (bar % p.bars === 0) pad(harmony(T, p, bar), T.root + p.oct + (sec === 'wait' ? 0 : 12), t, d6 * 16 * p.bars, inDrop ? 0.25 : open);
    }
  };

  const roll = (T, bar, s, t, total) => {
    const left = total - bar;
    if (left > (T.roll ?? total)) {
      if (s % 4 === 0) kickAt(t, 0.75);
      return;
    }
    const every = left > 4 ? 4 : left > 2 ? 2 : 1;
    if (left === 1 && s >= 12) return;
    if (s % every === 0) play(kit.snare, t, 0.1 + 0.26 * ((bar + s / 16) / total), layers.perc, { rate: 0.95 + 0.25 * ((bar + s / 16) / total), rev: 0.12 });
    if (left > 4 && s % 4 === 0) kickAt(t, 0.7);
  };

  // The countdown runs at 120 bpm, where one second is exactly two beats.
  const countdown = (bar, s, t) => {
    const pos = bar * 16 + s;
    if (s % 4 === 0 && bar < 12) kickAt(t, 0.35 + bar * 0.03);
    if (pos % 8 === 0) play(kit.rim, t, 0.2, fx, { rev: 0.4 });
    if (bar >= 8) {
      const every = bar < 12 ? 4 : bar < 14 ? 2 : 1;
      if (s % every === 0 && pos < 248) play(kit.snare, t, 0.06 + 0.016 * (bar - 8), layers.perc, { rev: 0.15 });
    }
    const left = (256 - pos) / 8;
    if (Number.isInteger(left) && left <= 10) {
      play(kit.bell, t, 0.16, fx, { rate: 1, rev: 0.2 });
      if (words[left]) play(words[left], t, 0.95, voice, { rev: 0.06 });
      onHit(t, 'count', left);
    }
    if (pos === 252) tone('lead', 60, t, layers.seq, { dur: 0.45, vel: 0.9, open: 0.7 });
  };

  const midnightHit = (t) => {
    fireworks(t + 0.1, 12);
    for (let i = 0; i < 5; i++) play(kit.bell, t + i * (60 / TRACKS[st.track].bpm) * 4, 0.45, fx, { rate: i % 2 ? 0.75 : 1, rev: 0.4 });
    if (words.year) play(words.year, t + (60 / TRACKS[st.track].bpm) * 8, 1, voice, { rev: 0.2 });
    onHit(t, 'midnight');
  };

  const scheduleStep = (t) => {
    const T = TRACKS[st.track];
    const s = st.step % 16;
    const bar = st.step >> 4;
    const d6 = 60 / st.bpm / 4;
    if (!st.mix && ['intro', 'groove', 'drop', 'outro'].includes(st.section)) drums(T, st.section, bar, s, t, d6);
    if (!st.mix && st.section === 'build') roll(T, bar, s, t, st.bars);
    if (st.section === 'countdown') countdown(bar, s, t);
    if (st.section === 'drop' && bar && bar % 8 === 0 && s === 0) play(kit.crash, t, 0.22, fx);
    if (st.section !== 'mix') {
      tonal(T, st.section, bar, s, t, d6);
      onStep(t, { ...st, bar, s, deck: null, at: bar, long: 240 / st.bpm });
    }
    if (st.mix) mixStep(t, s, d6);
  };

  let set = null;

  // Transitions work like a DJ's. For four bars the old track keeps playing over the new track's
  // drums, which run at the old tempo. Then the drums are alone for four bars and slide to the new
  // tempo, while the old melody dies away in an echo. No two melodies or tempos ever collide.
  const OVERLAP = 4;
  const ALONE = 4;
  const startMix = (to, t) => {
    st.mix = { ...to, n: 0, beats: 0, from: null, drums: null };
    st.queueDeck = null;
    st.queueTrack = null;
    st.queueSection = null;
    if (st.deck) set.fadeOut('drums', t, 0.012);
    if (to.deck !== undefined) {
      st.mix.drums = set.drumsOnly(to.deck, t);
      rumbleGain.gain.setTargetAtTime(0, t, 0.02);
      set.keep(st.deck?.i, to.deck);
    } else rumbleGain.gain.setTargetAtTime(TRACKS[to.track].rumble * 0.4, t, 0.02);
    play(kit.crash, t, 0.16, fx, { rev: 0.2 });
  };
  const endMix = (t) => {
    st.mix?.drums?.end(t);
    st.mix = null;
    drumTrack = null;
  };
  // Runs at every bar line of a transition; true means that the bar has been dealt with.
  const mixBar = (t) => {
    const { mix } = st;
    mix.n += 1;
    const bar = 240 / st.bpm;
    if (mix.n === OVERLAP - 1) {
      if (st.deck) {
        set.fadeOut('bass', t, 0.05);
        set.fadeOut('melody', t, bar * 0.98, delayIn);
      }
    } else if (mix.n === OVERLAP) {
      mix.from = st.bpm;
      if (st.deck) leaveDeck(t, 0.01);
      st.section = 'mix';
      st.step = 0;
      st.bars = ALONE;
      riser(t, bar * ALONE);
      return true;
    } else if (mix.n >= OVERLAP + ALONE) {
      endMix(t);
      play(kit.crash, t, 0.24, fx, { rev: 0.2 });
      play(kit.impact, t, 0.22, fx);
      if (mix.deck !== undefined) enterDeck(mix.deck, t, set.tracks[mix.deck].entry);
      else {
        if (st.deck) leaveDeck(t, 0.2);
        setTrack(mix.track, t);
        st.bpm = st.target;
        st.journey = JOURNEY.indexOf('groove');
        enter('groove', t);
      }
      return true;
    }
    return st.section === 'mix';
  };
  // Runs at every sixteenth of a transition.
  const mixStep = (t, s, length) => {
    const { mix } = st;
    if (s % 4 === 0) {
      if (st.section === 'mix') {
        const to = mix.deck !== undefined ? 60 / mix.drums.beat((OVERLAP + ALONE) * 4 - 1) : TRACKS[mix.track].bpm;
        const x = Math.min(1, (mix.beats - OVERLAP * 4 + 1) / (ALONE * 4 - 2));
        st.bpm = mix.from + (to - mix.from) * x * x * (3 - 2 * x);
        st.target = st.bpm;
        length = 60 / st.bpm / 4;
        setSpace(t);
      }
      mix.drums?.speed(mix.drums.beat(mix.beats) / (length * 4), t);
      mix.beats += 1;
      if (mix.deck !== undefined) onHit(t, 'kick');
    }
    const last = mix.n === OVERLAP + ALONE - 1 && s >= 12; // one beat of silence before the new track
    if (last && s === 12) mix.drums?.end(t, 0.02);
    if (mix.track !== undefined && !last) {
      drumTrack = mix.track;
      drums(TRACKS[mix.track], 'groove', mix.n < OVERLAP ? 4 + mix.n : 8 + mix.n, s, t, length);
      drumTrack = null;
    }
    if (st.section === 'mix') {
      const shown = mix.deck !== undefined ? { deck: mix.deck, at: set.tracks[mix.deck].beat + mix.n } : { deck: null, track: mix.track, at: 0 };
      onStep(t, { ...st, ...shown, bar: st.step >> 4, s, long: 240 / st.bpm });
    }
  };

  const enterDeck = (i, t, bar = 0) => {
    set.play(i, bar, t);
    st.deck = { i, bar, loop: bar };
    st.resume = i;
    st.queueDeck = null;
    st.queueTrack = null;
    st.queueSection = null;
    st.step = 0;
    autoHP.frequency.cancelScheduledValues(t);
    autoHP.frequency.setTargetAtTime(10, t, 0.003);
    rumbleGain.gain.setTargetAtTime(0, t, 0.03);
    const next = i + 1 < set.tracks.length ? i + 1 : 0;
    set.keep(i, next);
    set.load(next).catch(() => {});
  };

  const leaveDeck = (t, fade) => {
    set.release(t, fade);
    st.deck = null;
  };

  const deckBar = (t) => {
    const { deck, mix } = st;
    const count = set.barCount(deck.i);
    const before = set.partAt(deck.i, deck.bar).part;
    let bar = deck.bar + 1;
    const jump = (b) => {
      set.play(deck.i, b, t);
      deck.loop = b;
      if (mix) set.fadeOut('drums', t, 0.005);
      return b;
    };
    const phrase = (b) => (b - set.partAt(deck.i, b).from) % 4 === 0 || set.partAt(deck.i, b).from === b;
    if (mix) {
      if (bar >= count) bar = jump(Math.max(0, count - OVERLAP));
    } else if (st.queueSection && (st.now || deck.led || phrase(bar))) {
      const to = st.queueSection;
      const b = set.find(deck.i, to, deck.bar);
      st.queueSection = null;
      st.now = false;
      deck.led = false;
      if (b !== null) {
        bar = jump(b);
        if (to === 'break') {
          play(kit.impact, t, 0.25, fx, { rev: 0.4 });
          fall(t, 2.5);
        } else play(kit.crash, t, to === 'drop' ? 0.26 : 0.16, fx, { rev: 0.2 });
      }
    } else if (bar >= count) {
      const next = set.tracks[deck.i + 1];
      if (st.auto && next?.follows && set.ready(deck.i + 1)) return enterDeck(deck.i + 1, t);
      bar = jump(Math.max(0, bar - (st.auto ? OVERLAP : set.LOOP)));
    } else if (st.auto) deck.loop = null;
    else {
      // Without autopilot eight bars repeat, but a build-up always runs on into its drop.
      const now = set.partAt(deck.i, bar);
      if (before === 'build' && now.part !== 'build') deck.loop = bar;
      deck.loop ??= bar;
      if (now.part !== 'build' && bar - deck.loop >= set.LOOP) bar = jump(deck.loop);
    }
    deck.bar = bar;
    st.step = 0;
    // The bar before a jump leads up to it.
    if (st.queueSection && !mix && phrase(bar + 1) && set.find(deck.i, st.queueSection, bar) !== null) {
      deck.led = true;
      const length = set.barLength(deck.i, bar);
      if (st.queueSection !== 'break') riser(t, length);
      if (st.queueSection === 'drop') for (const id of ['drums', 'bass']) set.fadeOut(id, t + length * 0.75, 0.02);
    }
    // Near its end a track hands over to the next, unless the recording runs straight on.
    if (st.auto && !mix && !st.queueSection && bar === Math.max(0, count - OVERLAP)) {
      const next = deck.i + 1;
      if (next >= set.tracks.length) startMix({ track: 0 }, t);
      else if (!set.tracks[next].follows && set.ready(next)) startMix({ deck: next }, t);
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
      set.play(deck.i, deck.bar, t, st.step / 16);
      return;
    }
    const s = st.step % 16;
    let bar = (st.step >> 4) + by;
    let j = st.journey;
    while (bar < 0 && j > 0) bar += SECTIONS[JOURNEY[--j]].bars;
    while (j < JOURNEY.length - 1 && bar >= SECTIONS[JOURNEY[j]].bars) bar -= SECTIONS[JOURNEY[j++]].bars;
    bar = clamp(bar, 0, SECTIONS[JOURNEY[j]].bars - 1);
    if (j !== st.journey || JOURNEY[j] === 'build') {
      st.journey = j;
      enter(JOURNEY[j], t);
      if (JOURNEY[j] === 'build') bar = 0; // its rising noise needs the whole length
    }
    st.step = bar * 16 + s;
  };

  // Decides at each bar line what comes next.
  const barLine = (t) => {
    const bar = st.step >> 4;
    if (st.phase !== 'wait') {
      const deckReady = st.queueDeck !== null && set?.ready(st.queueDeck);
      if (st.mix && st.now) st.mix.n = OVERLAP + ALONE;
      else if (st.now && deckReady) {
        st.now = false;
        return enterDeck(st.queueDeck, t, set.tracks[st.queueDeck].entry);
      }
      if ((deckReady || st.queueTrack !== null) && !st.now && !(st.mix?.n >= OVERLAP)) {
        endMix(t);
        startMix(deckReady ? { deck: st.queueDeck } : { track: st.queueTrack }, t);
        return st.deck ? deckBar(t) : undefined;
      }
      if (st.mix) {
        if (mixBar(t)) st.now = false;
        else if (st.deck) deckBar(t);
        return;
      }
      if (st.deck && st.queueTrack === null) return deckBar(t);
    } else endMix(t);
    st.now &&= st.queueSection !== null;
    if (st.deck) {
      if (st.phase === 'wait') st.resume = (st.deck.i + 1) % set.tracks.length;
      leaveDeck(t, st.phase === 'wait' ? 2 : 0.02);
      if (!st.phase) st.section = 'groove';
    }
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
    const done = bar >= st.bars;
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
      st.journey = JOURNEY.indexOf(st.queueSection);
      enter(st.queueSection, t);
      st.queueSection = null;
      return;
    }
    if (!done) return;
    if (st.section === 'build') {
      st.journey = JOURNEY.indexOf('drop', st.journey);
      enter('drop', t);
    } else if (st.auto) {
      st.journey += 1;
      if (st.journey >= JOURNEY.length) {
        st.journey = 0;
        const last = TRACKS.length - 1; // the New Year track waits for midnight
        let nextTrack = st.track >= last - 1 ? 0 : st.track + 1;
        while (nextTrack < last && TRACKS[nextTrack].hard) nextTrack += 1;
        if (nextTrack >= last) nextTrack = 0;
        if (nextTrack === 0) {
          st.pass += 1;
          if (set?.ready(st.resume)) return startMix({ deck: st.resume }, t);
        } else if (nextTrack >= 4) set?.load(st.resume).catch(() => {});
        setTrack(nextTrack, t);
      }
      enter(JOURNEY[st.journey], t);
    } else {
      // Without autopilot a section repeats until you choose another one.
      st.step = 0;
      if (st.section === 'intro' || st.section === 'break') st.step = 16 * 4;
    }
  };

  const tick = (until) => {
    while (st.playing && st.next < until) {
      const m = st.midnight;
      if (m !== null && !st.phase && st.next >= m - 92) st.phase = 'wait';
      if (st.phase === 'wait' && st.next >= m - 32 - 1e-6) {
        st.phase = 'count';
        endMix(m - 32);
        if (st.deck) leaveDeck(m - 32, 0.5);
        st.next = m - 32;
        st.bpm = 120;
        st.target = 120;
        if (st.track !== TRACKS.length - 1) setTrack(TRACKS.length - 1, st.next);
        st.target = 120;
        setSpace(st.next);
        enter('countdown', st.next);
      }
      if (st.phase === 'count' && st.step >= 256) {
        st.phase = null;
        st.midnight = null;
        st.next = m;
        st.bpm = TRACKS[st.track].bpm;
        st.target = st.bpm;
        st.auto = true;
        setSpace(m);
        enter('drop', m);
        st.journey = JOURNEY.lastIndexOf('drop');
        midnightHit(m);
      } else if (!st.phase && st.step % 16 === 0 && st.step > 0) barLine(st.next);
      else if (st.phase === 'wait' && st.step % 16 === 0) barLine(st.next);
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
    throwSend.gain.setTargetAtTime(user.space * 0.9, t, 0.03);
  };

  let holdKick = false;
  let hardness = 1;
  const mutes = Object.fromEntries(LAYERS.map((l) => [l.id, false]));
  const levels = { drums: 1, bass: 1, melody: 1 };
  const applyMutes = () => {
    for (const { id } of LAYERS) layers[id].gain.setTargetAtTime(mutes[id] || (holdKick && (id === 'kick' || id === 'bass')) ? 0 : levels[CHANNEL[id]] * TRIM[id] * (['kick', 'perc', 'brk', 'hats'].includes(id) ? 0.4 + 0.6 * hardness : 1), ctx.currentTime, 0.008);
  };

  return {
    st, user, mutes, words, analyser, meters, live, tick,
    start(t) {
      setTrack(st.track, t);
      st.bpm = st.target;
      setSpace(t);
      st.next = t;
      st.playing = true;
      pre.gain.cancelScheduledValues(0);
      enter(st.section, t);
    },
    stop() {
      endMix(ctx.currentTime);
      st.now = false;
      st.playing = false;
      st.phase = null;
      st.queueSection = null;
      st.queueTrack = null;
      st.queueDeck = null;
      if (st.deck) leaveDeck(ctx.currentTime, 0.1);
      // Fade the ringing sounds out and open up again once they are over.
      const t = ctx.currentTime;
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
      pre.gain.cancelScheduledValues(0);
      pre.gain.setTargetAtTime(0.8, t, 0.01);
      enterDeck(i, t);
    },
    // Asking twice for the same track or part skips the transition and takes the next bar.
    async deck(i) {
      if (st.queueDeck === i || st.mix?.deck === i || st.deck?.i === i) st.now = true;
      st.queueTrack = null;
      if (st.mix?.deck === i) return;
      st.queueDeck = i;
      await set.load(i);
    },
    section(name) {
      if (st.queueSection === name) st.now = true;
      st.queueSection = name;
    },
    // Jumps by whole bars at the next sixteenth.
    seek(bars) {
      st.seek = (st.seek ?? 0) + bars;
    },
    // Level of a mixer channel, 0 to 1.
    level(id, x) {
      levels[id] = x;
      set?.level(id, x);
      applyMutes();
    },
    track(i) {
      if (st.queueTrack === i || st.mix?.track === i) st.now = true;
      st.queueDeck = null;
      if (st.mix?.track !== i) st.queueTrack = i;
    },
    armMidnight(ctxTime) {
      st.midnight = ctxTime;
    },
    disarm() {
      st.midnight = null;
      if (st.phase) {
        st.phase = null;
        st.queueSection = 'drop';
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
      applyFilter();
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
    holdKick(on) {
      holdKick = on;
      set?.hold(on);
      applyMutes();
    },
    stutter(on) {
      const t = ctx.currentTime;
      stutterIn.gain.setTargetAtTime(on ? 0 : 1, t, 0.002);
      stutterFb.gain.setTargetAtTime(on ? 1 : 0, t, 0.002);
      stutterWet.gain.setTargetAtTime(on ? 1 : 0, t, 0.002);
      stutterDry.gain.setTargetAtTime(on ? 0 : 1, t, 0.002);
    },
    hit(name) {
      const t = ctx.currentTime + 0.005;
      if (name === 'crash') play(kit.crash, t, 0.4, fx, { rev: 0.3 });
      if (name === 'impact') play(kit.impact, t, 0.6, fx, { rev: 0.4 });
      if (name === 'siren') siren(t);
      if (name === 'firework') fireworks(t, 4);
      if (name === 'bell') play(kit.bell, t, 0.4, fx, { rev: 0.4 });
      if (name === 'clap') play(kit.clap, t, 0.6, fx, { rev: 0.3, dly: 0.4 });
      onHit(t, name);
    },
    note: (sound, midi, vel, bend) => tone(sound, midi, ctx.currentTime, live, { vel, open: 0.75, bend }),
  };
};
