import { TRACKS } from './tracks.js';

const frames = [];
const sparks = [];
let lastKick = 0;
let spectrum = null;

// Everything moves smoothly and nothing flashes, so it is safe on a big screen.
export const drawStage = (canvas, view, analyser, full, target, current) => {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
  const c = canvas.getContext('2d');
  const now = performance.now();
  const { color } = current;
  c.clearRect(0, 0, w, h);

  if (view.kick !== lastKick) {
    lastKick = view.kick;
    frames.push(now);
    if (frames.length > 10) frames.shift();
  }
  if (full) {
    for (const t of frames) {
      const x = (now - t) / 2600;
      if (x > 1) continue;
      const size = (0.12 + 0.95 * x ** 0.8) * Math.max(w, h);
      c.globalAlpha = 0.55 * (1 - x) ** 1.5;
      c.strokeStyle = color;
      c.lineWidth = (1 - x) * 0.022 * h + 1;
      c.strokeRect(w / 2 - size / 2, h / 2 - (size * h) / w / 2, size, (size * h) / w);
    }
  }
  if (analyser) {
    spectrum ??= new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(spectrum);
    const n = full ? 48 : 96;
    c.fillStyle = color;
    c.globalAlpha = full ? 0.8 : 0.22;
    for (let i = 0; i < n; i++) {
      const bin = Math.floor(1.6 * 430 ** (i / n));
      const v = (spectrum[bin] / 255) ** 1.8;
      const bh = v * h * (full ? 0.3 : 0.95);
      c.fillRect((i * w) / n + 1, h - bh, w / n - 2 * dpr, bh);
    }
  }
  c.globalAlpha = 1;
  if (!full) return;

  const text = (s, size, y, alpha = 1, fill = '#f1efe8') => {
    c.globalAlpha = alpha;
    c.fillStyle = fill;
    c.font = `700 ${size * h}px 'TeX Gyre Heros', 'Helvetica Neue', 'Liberation Sans', Arial, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(s, w / 2, y * h);
    c.globalAlpha = 1;
  };
  const party = view.party ? (now - view.party) / 1000 : 1e9;
  if (view.count !== null) text(String(view.count), 0.62, 0.47);
  else if (party < 60) {
    text('2027', 0.42, 0.42);
    text('Frohes neues Jahr', 0.085, 0.7, 1, color);
    if (sparks.length < 700 && Math.random() < 0.06) {
      const x = w * (0.1 + 0.8 * Math.random());
      const y = h * (0.1 + 0.4 * Math.random());
      const col = TRACKS[Math.floor(Math.random() * TRACKS.length)].color;
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = h * (0.05 + 0.25 * Math.random());
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: now, col });
      }
    }
  } else if (['wait', 'countdown'].includes(view.section) && target) {
    text(String(Math.max(0, Math.ceil((target - Date.now()) / 1000))), 0.4, 0.47, 0.9);
  } else {
    text(current.name, Math.min(0.2, 1.7 / current.name.length), 0.46);
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    const a = (now - s.t) / 1000;
    if (a > 1.8) {
      sparks.splice(i, 1);
      continue;
    }
    const drag = (1 - Math.exp(-2.2 * a)) / 2.2;
    c.globalAlpha = 1 - a / 1.8;
    c.fillStyle = s.col;
    c.fillRect(s.x + s.vx * drag * 1.6, s.y + s.vy * drag * 1.6 + 0.09 * h * a * a, 0.006 * h, 0.006 * h);
  }
  c.globalAlpha = 1;
};
