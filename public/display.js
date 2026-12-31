// The waveforms, a scrolling close-up around the playhead and the whole track, and the spectrum.
import { barsOf, JOURNEY, LAYERS, SECTIONS } from './tracks.js';

const RATE = 150; // frames a second in the .peaks files
// What each byte of a frame shows: the layers of the synths, or the recordings' three stems by frequency.
const lane = (id, name, color, channel) => ({ id, name, color, channel });
const OWN = [...LAYERS, { id: 'fx', name: 'Effekte' }].map(({ id, name }) =>
  lane(id, name, id, ['rumble', 'bass'].includes(id) ? 'bass' : ['seq', 'hook', 'stab', 'pad'].includes(id) ? 'melody' : id === 'fx' ? null : 'drums'),
);
const RECORDED = [
  lane('kick', 'Kick', 'kick', 'drums'),
  lane('snare', 'Snare', 'perc', 'drums'),
  lane('hats', 'Hi-Hats', 'hats', 'drums'),
  lane('sub', 'Subbass', 'rumble', 'bass'),
  lane('bass', 'Bass', 'bass', 'bass'),
  lane('low', 'Synth tief', 'stab', 'melody'),
  lane('mid', 'Synth Mitte', 'seq', 'melody'),
  lane('high', 'Synth hoch', 'hook', 'melody'),
];
OWN.forEach((l, i) => {
  l.at = i;
});
RECORDED.forEach((l, i) => {
  l.at = i;
});
const sizes = new Map();
export const lanesOf = (track) =>
  sizes.get(track) ??
  sizes.set(track, track.bars ? RECORDED : OWN.filter(({ id }) => (id === 'brk' ? track.brk || track.second?.brk : id === 'hook' ? track.hook || track.second?.hook : true))).get(track);
const bytes = (track) => (track.bars ? RECORDED : OWN).length;
export const RULER = 17; // height of the bar numbers
const css = getComputedStyle(document.documentElement);
const color = Object.fromEntries(
  ['kick', 'rumble', 'bass', 'hats', 'perc', 'brk', 'seq', 'hook', 'stab', 'pad', 'fx', 'melody', 'signal', 'glass-text', 'glass-dim'].map((n) => [n, css.getPropertyValue(`--${n}`)]),
);
const HEAD = 0.36; // where the playhead stands
const past = []; // levels of the synths, which have no recording to draw from
const FONT = "'TeX Gyre Heros', 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif";

const fit = (canvas) => {
  const dpr = devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, w, h);
  return { c, w, h, dpr };
};

// Lists the parts with their first bar, for a recording or for one of the synth tracks.
export const partsOf = (track) => {
  if (track.bars) {
    const total = track.bars.length - 1;
    return { total, parts: track.parts.map(([id, from], i) => ({ id, from, to: track.parts[i + 1]?.[1] ?? total })) };
  }
  let from = 0;
  const parts = JOURNEY.map((id, j) => ({ id, from, to: (from += barsOf(j)) }));
  return { total: from, parts };
};

export const seconds = (track, bar) => {
  if (!track.bars) return (bar * 240) / track.bpm;
  const i = Math.max(0, Math.min(track.bars.length - 2, Math.floor(bar)));
  return track.bars[i] + (bar - i) * (track.bars[i + 1] - track.bars[i]);
};

export const drawWave = (canvas, track, bar, peaks, levels, playing, now, barMs) => {
  const { c, w, h, dpr } = fit(canvas);
  const perBar = w / 6;
  const head = w * HEAD;
  const { total, parts } = partsOf(track);
  const first = Math.max(0, Math.floor(bar - head / perBar));
  // Beats and bars
  c.font = `${11 * dpr}px ${FONT}`;
  c.textBaseline = 'top';
  for (let b = first * 4; b <= Math.min(total, bar + (w - head) / perBar) * 4; b++) {
    const x = head + (b / 4 - bar) * perBar;
    c.fillStyle = b % 4 ? '#26251f' : '#4a473c';
    c.fillRect(Math.round(x), b % 4 ? RULER * dpr : 0, dpr, h);
    c.fillStyle = b % 4 ? '#5d594f' : color['glass-dim'];
    if (b < total * 4) c.fillText(b % 4 ? `.${(b % 4) + 1}` : String(b / 4 + 1), x + 5 * dpr, 3 * dpr);
  }
  const step = 3 * dpr;
  let top = RULER * dpr;
  const lanes = lanesOf(track);
  const row = bytes(track);
  const size = (h - RULER * dpr) / lanes.length;
  lanes.forEach(({ id, at, color: tint, channel }) => {
    const mid = top + size / 2;
    c.fillStyle = color[tint];
    if (peaks) {
      for (let x = 0; x < w; x += step) {
        // Bars stay locked to the sound while scrolling, so that they don't flicker.
        const pos = (Math.round((bar * perBar - head) / step) * step + x) / perBar;
        if (pos < 0 || pos >= total) continue;
        const a = Math.floor(seconds(track, pos) * RATE);
        const z = Math.max(a + 1, Math.floor(seconds(track, pos + step / perBar) * RATE));
        let v = 0;
        for (let i = a; i < z; i++) v = Math.max(v, peaks[i * row + at] ?? 0);
        const y = Math.max(dpr, (v / 255) ** 1.3 * size * 0.92 * (levels.off?.[id] ? 0 : (levels[channel] ?? 1)));
        const px = head + (pos - bar) * perBar;
        c.globalAlpha = px < head ? 0.5 : 1;
        c.fillRect(px, mid - y / 2, step - dpr, y);
      }
    } else {
      c.globalAlpha = 0.6;
      for (const p of past) {
        const x = head - ((now - p.t) / barMs) * perBar;
        if (x < 0) continue;
        const y = Math.max(dpr, Math.min(1, p[id] ?? 0) * size * 0.92);
        c.fillRect(x - step, mid - y / 2, step - dpr, y);
      }
    }
    c.globalAlpha = 1;
    top += size;
    c.fillStyle = '#24231e';
    c.fillRect(0, top, w, dpr);
  });
  // Part boundaries
  c.font = `${13 * dpr}px ${FONT}`;
  c.textBaseline = 'top';
  for (const p of parts) {
    const x = head + (p.from - bar) * perBar;
    if (x < -200 * dpr || x > w) continue;
    c.fillStyle = color['glass-text'];
    c.fillRect(x, 0, 2 * dpr, h);
    const label = SECTIONS[p.id].name;
    const width = c.measureText(label).width + 12 * dpr;
    c.fillRect(x, 0, width, 19 * dpr);
    c.fillStyle = '#151512';
    c.fillText(label, x + 6 * dpr, 3 * dpr);
  }
  c.fillStyle = color.signal;
  c.fillRect(head - dpr, 0, 2 * dpr, h);
  if (playing) return;
  c.fillStyle = 'rgb(21 21 18 / 0.45)';
  c.fillRect(0, 0, w, h);
};

export const remember = (now, levels) => {
  past.push({ t: now, ...levels });
  while (past.length && now - past[0].t > 8000) past.shift();
};

const pictures = new WeakMap();
export const drawOverview = (canvas, track, bar, peaks, hover) => {
  const { c, w, h, dpr } = fit(canvas);
  const { total, parts } = partsOf(track);
  const ph = h;
  if (peaks) {
    // One block per bar and stem: a high block is loud, a missing one is silent.
    let pic = pictures.get(peaks);
    if (!pic || pic.width !== w || pic.height !== ph) {
      pic = new OffscreenCanvas(w, ph);
      const o = pic.getContext('2d');
      const lanes = lanesOf(track);
      const groups = ['drums', 'bass', 'melody'];
      const size = ph / groups.length;
      groups.forEach((channel, g) => {
        const own = lanes.filter((l) => l.channel === channel);
        const loud = Array.from({ length: total }, (_, b) => {
          const a = Math.floor(seconds(track, b) * RATE);
          const z = b + 1 < total ? Math.floor(seconds(track, b + 1) * RATE) : Math.floor(peaks.length / bytes(track));
          let sum = 0;
          for (const { at } of own) for (let i = a; i < z; i++) sum += (peaks[i * bytes(track) + at] ?? 0) ** 2;
          return Math.sqrt(sum / Math.max(1, z - a));
        });
        const most = Math.max(...loud, 1);
        o.fillStyle = color[{ drums: 'kick', bass: 'bass', melody: 'melody' }[channel]];
        loud.forEach((x, b) => {
          const y = x / most < 0.06 ? 0 : Math.max(2 * dpr, Math.round((x / most) * (size - 3 * dpr)));
          const x0 = Math.round((b / total) * w);
          o.fillRect(x0, Math.round((g + 1) * size) - y - dpr, Math.round(((b + 1) / total) * w) - x0 - dpr, y);
        });
      });
      pictures.set(peaks, pic);
    }
    c.drawImage(pic, 0, 0);
  } else {
    // The synth tracks show how full each part is.
    const full = { intro: 0.45, groove: 0.7, break: 0.25, build: 0.5, drop: 1, outro: 0.4 };
    for (const p of parts) {
      for (let b = p.from; b < p.to; b++) {
        const y = ph * full[p.id] * 0.9 * (p.id === 'build' ? 0.4 + (0.8 * (b - p.from)) / (p.to - p.from) : 1);
        c.fillStyle = p.id === 'break' || p.id === 'build' ? color.melody : color.kick;
        c.globalAlpha = 0.75;
        c.fillRect((b / total) * w, ph - y, w / total - 2 * dpr, y);
      }
    }
    c.globalAlpha = 1;
  }
  const x = (bar / total) * w;
  c.fillStyle = 'rgb(21 21 18 / 0.6)';
  c.fillRect(0, 0, x, ph);
  c.fillStyle = color.signal;
  c.fillRect(x - dpr, 0, 2 * dpr, h);
  if (hover !== null) {
    c.fillStyle = color['glass-text'];
    c.fillRect(hover * w, 0, dpr, h);
  }
};

const BANDS = 30;
const LOW = 32;
const HIGH = 16000;
let bins = null;
const fallen = new Float32Array(BANDS);
export const drawSpectrum = (canvas, analyser) => {
  const { c, w, h, dpr } = fit(canvas);
  const left = 14 * dpr;
  const foot = 20 * dpr;
  const width = (w - 2 * left) / BANDS;
  const row = 5.4 * dpr;
  const rows = Math.floor((h - foot - RULER * dpr) / row);
  if (analyser) {
    bins ??= new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
  }
  const hz = analyser ? analyser.context.sampleRate / analyser.fftSize : 0;
  for (let i = 0; i < BANDS; i++) {
    const from = LOW * (HIGH / LOW) ** (i / BANDS);
    const to = LOW * (HIGH / LOW) ** ((i + 1) / BANDS);
    let top = -120;
    if (hz) for (let k = Math.max(1, Math.round(from / hz)); k <= Math.max(Math.round(from / hz), Math.floor(to / hz)); k++) top = Math.max(top, bins[k]);
    // Music loses about 4 dB an octave towards the top, so the display is tilted to stay level.
    const x = Math.max(0, Math.min(1, (top + 74 + 3 * Math.log2(from / 60)) / 60));
    fallen[i] = Math.max(x, fallen[i] - 0.025);
    const lit = Math.round(fallen[i] * rows);
    for (let k = 0; k < rows; k++) {
      c.fillStyle = k >= lit ? '#201f1a' : k > rows * 0.88 ? color.signal : color['glass-text'];
      c.fillRect(left + i * width, h - foot - (k + 1) * row, width - 2 * dpr, row - 1.8 * dpr);
    }
  }
  c.font = `${10 * dpr}px ${FONT}`;
  c.textBaseline = 'alphabetic';
  c.fillStyle = color['glass-dim'];
  for (const [f, text] of /** @type {[number, string][]} */ ([
    [50, '50'],
    [200, '200'],
    [1000, '1k'],
    [5000, '5k'],
    [12000, '12k'],
  ]))
    c.fillText(text, left + (Math.log(f / LOW) / Math.log(HIGH / LOW)) * BANDS * width, h - 6 * dpr);
  c.fillText('Frequenzen in Hz', left, 12 * dpr);
};
