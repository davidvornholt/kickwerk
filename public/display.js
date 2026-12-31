// The waveforms, a scrolling close-up around the playhead and the whole track, and the spectrum.
import { barsOf, JOURNEY, SECTIONS } from './tracks.js';

const RATE = 150; // frames a second in the .peaks files
export const LANES = ['kick', 'snare', 'hats', 'bass', 'melody'];
export const LANE_NAMES = { kick: 'Kick', snare: 'Snare', hats: 'Hi-Hats', bass: 'Bass', melody: 'Melodie' };
export const LANE_SIZE = [0.25, 0.18, 0.15, 0.2, 0.22];
export const RULER = 17; // height of the bar numbers
const css = getComputedStyle(document.documentElement);
const color = Object.fromEntries([...LANES, 'signal', 'glass-text', 'glass-dim'].map((n) => [n, css.getPropertyValue(`--${n}`)]));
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

const seconds = (track, bar) => {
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
  LANES.forEach((lane, n) => {
    const size = LANE_SIZE[n] * (h - RULER * dpr);
    const mid = top + size / 2;
    c.fillStyle = color[lane];
    if (peaks) {
      for (let x = 0; x < w; x += step) {
        // Bars stay locked to the sound while scrolling, so that they don't flicker.
        const pos = (Math.round((bar * perBar - head) / step) * step + x) / perBar;
        if (pos < 0 || pos >= total) continue;
        const a = Math.floor(seconds(track, pos) * RATE);
        const z = Math.max(a + 1, Math.floor(seconds(track, pos + step / perBar) * RATE));
        let v = 0;
        for (let i = a; i < z; i++) v = Math.max(v, peaks[i * LANES.length + n] ?? 0);
        const y = Math.max(dpr, (v / 255) ** 1.3 * size * 0.92 * levels[lane]);
        const px = head + (pos - bar) * perBar;
        c.globalAlpha = px < head ? 0.5 : 1;
        c.fillRect(px, mid - y / 2, step - dpr, y);
      }
    } else {
      c.globalAlpha = 0.6;
      for (const p of past) {
        const x = head - ((now - p.t) / barMs) * perBar;
        if (x < 0) continue;
        const y = Math.max(dpr, Math.min(1, p[lane]) * size * 0.92);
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
    let pic = pictures.get(peaks);
    if (!pic || pic.width !== w || pic.height !== ph) {
      pic = new OffscreenCanvas(w, ph);
      const o = pic.getContext('2d');
      const step = 2 * dpr;
      for (let x = 0; x < w; x += step) {
        const a = Math.floor(seconds(track, (x / w) * total) * RATE);
        const z = Math.max(a + 1, Math.floor(seconds(track, ((x + step) / w) * total) * RATE));
        LANES.forEach((lane, n) => {
          let sum = 0;
          for (let i = a; i < z; i++) sum += (peaks[i * LANES.length + n] ?? 0) ** 2;
          const y = Math.min(1, (Math.sqrt(sum / (z - a)) / 255) * 1.7) * ph;
          o.fillStyle = color[lane];
          o.globalAlpha = [0.45, 0.35, 0.35, 0.9, 0.9][n];
          o.fillRect(x, ph - y, step - dpr / 2, y);
        });
      }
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
  for (const [f, text] of [[50, '50'], [200, '200'], [1000, '1k'], [5000, '5k'], [12000, '12k']]) c.fillText(text, left + (Math.log(f / LOW) / Math.log(HIGH / LOW)) * BANDS * width, h - 6 * dpr);
  c.fillText('Frequenzen in Hz', left, 12 * dpr);
};
