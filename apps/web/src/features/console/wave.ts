// The scrolling close-up of the waveforms around the playhead
import {
  isPart,
  PARTS,
  type Playable,
  partsOf,
  secondsAt,
} from '../../shared/music/journey';
import type { Channel, Layer } from '../../shared/music/types';
import { FONT, paint, type Surface, surfaceOf } from './canvas';
import { FRAME_RATE, frameSize, type Lane, lanesOf } from './waveforms';

// Height of the bar numbers
export const RULER = 17;
// Where the playhead stands, and how many bars are in view
const HEAD = 0.36;
const BARS_SHOWN = 6;
const REMEMBERED_MS = 8000;

export type Levels = Partial<Record<string, number>>;

// Levels of the synths, for tracks without a waveform
const past: Array<{ readonly t: number; readonly levels: Levels }> = [];

export const remember = (now: number, levels: Levels) => {
  past.push({ t: now, levels });
  while (past.length > 0 && now - past[0].t > REMEMBERED_MS) {
    past.shift();
  }
};

export type Picture = {
  readonly track: Playable;
  readonly bar: number;
  readonly barMs: number;
  readonly now: number;
  readonly playing: boolean;
  readonly peaks: Uint8Array | null;
  // How far the faders are open, and which layers are silenced
  readonly open: Readonly<Record<Channel, number>>;
  readonly muted: Partial<Readonly<Record<Layer, boolean>>>;
};

type Close = Surface & {
  readonly perBar: number;
  readonly head: number;
};

const drawRuler = (
  { c, w, h, dpr, perBar, head }: Close,
  { track, bar }: Picture,
) => {
  const { total } = partsOf(track);
  const first = Math.max(0, Math.floor(bar - head / perBar));
  const last = Math.min(total, bar + (w - head) / perBar) * 4;
  c.font = `${11 * dpr}px ${FONT}`;
  c.textBaseline = 'top';
  for (let beat = first * 4; beat <= last; beat += 1) {
    const x = head + (beat / 4 - bar) * perBar;
    const isBar = beat % 4 === 0;
    c.fillStyle = isBar ? '#4a473c' : '#26251f';
    c.fillRect(Math.round(x), isBar ? 0 : RULER * dpr, dpr, h);
    c.fillStyle = isBar ? paint('glass-dim') : '#5d594f';
    if (beat < total * 4) {
      const text = isBar ? String(beat / 4 + 1) : `.${(beat % 4) + 1}`;
      c.fillText(text, x + 5 * dpr, 3 * dpr);
    }
  }
};

type Strip = {
  readonly lane: Lane;
  readonly mid: number;
  readonly size: number;
};

const drawPeaks = (
  { c, w, dpr, perBar, head }: Close,
  { track, bar, open, muted }: Picture,
  { lane, mid, size }: Strip,
  peaks: Uint8Array,
) => {
  const { total } = partsOf(track);
  const row = frameSize(track);
  const step = 3 * dpr;
  // The bars stay locked to the sound while scrolling, so they don't flicker.
  const left = Math.round((bar * perBar - head) / step) * step;
  const isOff = lane.layer !== null && muted[lane.layer];
  const level = isOff || !lane.channel ? Number(!isOff) : open[lane.channel];
  for (let x = Math.max(0, -left); x < w; x += step) {
    const place = (left + x) / perBar;
    if (place >= total) {
      break;
    }
    const from = Math.floor(secondsAt(track, place) * FRAME_RATE);
    const to = Math.floor(secondsAt(track, place + step / perBar) * FRAME_RATE);
    let top = 0;
    for (let i = from; i < Math.max(from + 1, to); i += 1) {
      top = Math.max(top, peaks[i * row + lane.at] ?? 0);
    }
    const height = Math.max(dpr, (top / 255) ** 1.3 * size * 0.92 * level);
    const at = head + (place - bar) * perBar;
    c.globalAlpha = at < head ? 0.5 : 1;
    c.fillRect(at, mid - height / 2, step - dpr, height);
  }
};

const drawPast = (
  { c, dpr, perBar, head }: Close,
  { now, barMs }: Picture,
  { lane, mid, size }: Strip,
) => {
  const step = 3 * dpr;
  c.globalAlpha = 0.6;
  for (const { t, levels } of past) {
    const x = head - ((now - t) / barMs) * perBar;
    if (x >= 0) {
      const height = Math.max(
        dpr,
        Math.min(1, levels[lane.id] ?? 0) * size * 0.92,
      );
      c.fillRect(x - step, mid - height / 2, step - dpr, height);
    }
  }
};

const drawLanes = (close: Close, picture: Picture) => {
  const { c, w, h, dpr } = close;
  const lanes = lanesOf(picture.track);
  const size = (h - RULER * dpr) / lanes.length;
  for (const [n, lane] of lanes.entries()) {
    const top = RULER * dpr + n * size;
    const strip = { lane, mid: top + size / 2, size };
    c.fillStyle = paint(lane.color);
    if (picture.peaks) {
      drawPeaks(close, picture, strip, picture.peaks);
    } else {
      drawPast(close, picture, strip);
    }
    c.globalAlpha = 1;
    c.fillStyle = '#24231e';
    c.fillRect(0, top + size, w, dpr);
  }
};

const drawParts = (
  { c, w, h, dpr, perBar, head }: Close,
  { track, bar }: Picture,
) => {
  c.font = `${13 * dpr}px ${FONT}`;
  c.textBaseline = 'top';
  for (const { id, from } of partsOf(track).parts) {
    const x = head + (from - bar) * perBar;
    if (x >= -200 * dpr && x <= w && isPart(id)) {
      const { name } = PARTS[id];
      c.fillStyle = paint('glass-text');
      c.fillRect(x, 0, 2 * dpr, h);
      c.fillRect(x, 0, c.measureText(name).width + 12 * dpr, 19 * dpr);
      c.fillStyle = paint('glass');
      c.fillText(name, x + 6 * dpr, 3 * dpr);
    }
  }
};

export const drawWave = (canvas: HTMLCanvasElement, picture: Picture) => {
  const surface = surfaceOf(canvas);
  const { c, w, h, dpr } = surface;
  const close = { ...surface, perBar: w / BARS_SHOWN, head: w * HEAD };
  drawRuler(close, picture);
  drawLanes(close, picture);
  drawParts(close, picture);
  c.fillStyle = paint('signal');
  c.fillRect(close.head - dpr, 0, 2 * dpr, h);
  if (!picture.playing) {
    c.fillStyle = 'rgb(21 21 18 / 0.45)';
    c.fillRect(0, 0, w, h);
  }
};
