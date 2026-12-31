// The big screen for the guests. Everything moves smoothly and nothing flashes,
// so it is safe to look at.
import type { Playable } from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import { FONT, type Surface, surfaceOf } from './canvas';
import { current, view } from './state';

const FRAME_MS = 2600;
const MOST_FRAMES = 10;
const BARS = 48;
const PARTY_SECONDS = 60;
const HALF_A_YEAR_MS = 183 * 24 * 60 * 60 * 1000;
const SPARK_SECONDS = 1.8;
const MOST_SPARKS = 700;
const SPARKS_AT_ONCE = 60;

type Spark = {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly t: number;
  readonly color: string;
};

const kicks: Array<number> = [];
let sparks: Array<Spark> = [];
let lastKick = 0;
let spectrum = new Uint8Array(0);

// Each kick sends out a frame.
const drawFrames = ({ c, w, h }: Surface, now: number, color: string) => {
  if (view.kick !== lastKick) {
    lastKick = view.kick;
    kicks.push(now);
    if (kicks.length > MOST_FRAMES) {
      kicks.shift();
    }
  }
  c.strokeStyle = color;
  for (const t of kicks) {
    const x = (now - t) / FRAME_MS;
    if (x <= 1) {
      const width = (0.12 + 0.95 * x ** 0.8) * Math.max(w, h);
      const height = (width * h) / w;
      c.globalAlpha = 0.55 * (1 - x) ** 1.5;
      c.lineWidth = (1 - x) * 0.022 * h + 1;
      c.strokeRect((w - width) / 2, (h - height) / 2, width, height);
    }
  }
  c.globalAlpha = 1;
};

const drawBars = (
  { c, w, h, dpr }: Surface,
  analyser: AnalyserNode,
  color: string,
) => {
  if (spectrum.length !== analyser.frequencyBinCount) {
    spectrum = new Uint8Array(analyser.frequencyBinCount);
  }
  analyser.getByteFrequencyData(spectrum);
  c.fillStyle = color;
  c.globalAlpha = 0.8;
  for (let i = 0; i < BARS; i += 1) {
    const bin = Math.floor(1.6 * 430 ** (i / BARS));
    const height = (spectrum[bin] / 255) ** 1.8 * h * 0.3;
    c.fillRect((i * w) / BARS + 1, h - height, w / BARS - 2 * dpr, height);
  }
  c.globalAlpha = 1;
};

type Line = {
  readonly size: number;
  readonly y: number;
  readonly alpha?: number;
  readonly color?: string;
};
const drawText = (
  { c, w, h }: Surface,
  text: string,
  { size, y, alpha = 1, color = '#f1efe8' }: Line,
) => {
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.font = `700 ${size * h}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, w / 2, y * h);
  c.globalAlpha = 1;
};

const launch = ({ w, h }: Surface, now: number) => {
  const x = w * (0.1 + 0.8 * Math.random());
  const y = h * (0.1 + 0.4 * Math.random());
  const { color } = TRACKS[Math.floor(Math.random() * TRACKS.length)];
  for (let i = 0; i < SPARKS_AT_ONCE; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = h * (0.05 + 0.25 * Math.random());
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      t: now,
      color,
    });
  }
};

const drawSparks = ({ c, h }: Surface, now: number) => {
  sparks = sparks.filter(({ t }) => now - t <= SPARK_SECONDS * 1000);
  for (const { x, y, vx, vy, t, color } of sparks) {
    const age = (now - t) / 1000;
    const way = ((1 - Math.exp(-2.2 * age)) / 2.2) * 1.6;
    const size = 0.006 * h;
    c.globalAlpha = 1 - age / SPARK_SECONDS;
    c.fillStyle = color;
    c.fillRect(x + vx * way, y + vy * way + 0.09 * h * age * age, size, size);
  }
  c.globalAlpha = 1;
};

const drawWords = (
  surface: Surface,
  { name, color }: Playable,
  target: number | null,
) => {
  const now = performance.now();
  const isParty = view.party > 0 && now - view.party < PARTY_SECONDS * 1000;
  if (view.count !== null) {
    drawText(surface, String(view.count), { size: 0.62, y: 0.47 });
  } else if (isParty) {
    // Also right before midnight, when the countdown is rehearsed
    const year = new Date(Date.now() + HALF_A_YEAR_MS).getFullYear();
    drawText(surface, String(year), { size: 0.42, y: 0.42 });
    drawText(surface, 'Frohes neues Jahr', { size: 0.085, y: 0.7, color });
    if (sparks.length < MOST_SPARKS && Math.random() < 0.06) {
      launch(surface, now);
    }
  } else if (
    target &&
    (view.section === 'wait' || view.section === 'countdown')
  ) {
    const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
    drawText(surface, String(left), { size: 0.4, y: 0.47, alpha: 0.9 });
  } else {
    drawText(surface, name, {
      size: Math.min(0.2, 1.7 / name.length),
      y: 0.46,
    });
  }
};

export const drawStage = (
  canvas: HTMLCanvasElement,
  analyser: AnalyserNode | null,
  target: number | null,
) => {
  const surface = surfaceOf(canvas, 2);
  const now = performance.now();
  const track = current();
  drawFrames(surface, now, track.color);
  if (analyser) {
    drawBars(surface, analyser, track.color);
  }
  drawWords(surface, track, target);
  drawSparks(surface, now);
};
