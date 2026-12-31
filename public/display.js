// The two waveforms: a scrolling close-up around the playhead, and the whole track with its parts.
import { JOURNEY, SECTIONS } from './tracks.js';

const RATE = 150; // frames a second in the .peaks files
const LANES = ['drums', 'bass', 'melody'];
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
  const parts = JOURNEY.map((id) => ({ id, from, to: (from += SECTIONS[id].bars) }));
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
  for (let b = first * 4; b <= Math.min(total, bar + (w - head) / perBar) * 4; b++) {
    const x = head + (b / 4 - bar) * perBar;
    c.fillStyle = b % 4 ? '#2a2923' : '#4a473c';
    c.fillRect(Math.round(x), 0, dpr, h);
  }
  const lanes = [0.4, 0.27, 0.33];
  const step = 3 * dpr;
  let top = 0;
  LANES.forEach((lane, n) => {
    const size = lanes[n] * h;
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
        for (let i = a; i < z; i++) v = Math.max(v, peaks[i * 3 + n] ?? 0);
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
  const text = 20 * dpr;
  const ph = h - text;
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
          for (let i = a; i < z; i++) sum += (peaks[i * 3 + n] ?? 0) ** 2;
          const y = Math.min(1, (Math.sqrt(sum / (z - a)) / 255) * 1.7) * ph;
          o.fillStyle = color[lane];
          o.globalAlpha = [0.55, 0.9, 0.9][n];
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
        c.fillStyle = p.id === 'break' || p.id === 'build' ? color.melody : color.drums;
        c.globalAlpha = 0.75;
        c.fillRect((b / total) * w, ph - y, w / total - 2 * dpr, y);
      }
    }
    c.globalAlpha = 1;
  }
  const x = (bar / total) * w;
  c.fillStyle = 'rgb(21 21 18 / 0.6)';
  c.fillRect(0, 0, x, ph);
  c.font = `${12 * dpr}px ${FONT}`;
  c.textBaseline = 'middle';
  for (const p of parts) {
    const px = (p.from / total) * w;
    const active = bar >= p.from && bar < p.to;
    c.fillStyle = active ? color['glass-text'] : color['glass-dim'];
    c.fillRect(px, 0, dpr, h);
    const label = SECTIONS[p.id].name;
    if (c.measureText(label).width + 8 * dpr < ((p.to - p.from) / total) * w) c.fillText(label, px + 6 * dpr, h - text / 2 + dpr);
  }
  c.fillStyle = color.signal;
  c.fillRect(x - dpr, 0, 2 * dpr, h);
  if (hover !== null) {
    c.fillStyle = color['glass-text'];
    c.fillRect(hover * w, 0, dpr, h);
  }
};
