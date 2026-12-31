// The whole track at a glance, with the playhead
import {
  CHANNELS,
  type Playable,
  partsOf,
  type Stretch,
  secondsAt,
} from '../../shared/music/journey';
import type { Channel, Part } from '../../shared/music/types';
import {
  contextOf,
  type Paint,
  paint,
  type Surface,
  surfaceOf,
} from './canvas';
import { FRAME_RATE, frameSize, lanesOf } from './waveforms';

const PAINTS: Record<Channel, Paint> = {
  drums: 'kick',
  bass: 'bass',
  melody: 'melody',
};
const pictures = new WeakMap<Uint8Array, OffscreenCanvas>();

// How loud a channel is in each bar
const loudnessOf = (track: Playable, peaks: Uint8Array, channel: Channel) => {
  const { total } = partsOf(track);
  const row = frameSize(track);
  const lanes = lanesOf(track).filter((lane) => lane.channel === channel);
  return Array.from({ length: total }, (_, bar) => {
    const from = Math.floor(secondsAt(track, bar) * FRAME_RATE);
    const to =
      bar + 1 < total
        ? Math.floor(secondsAt(track, bar + 1) * FRAME_RATE)
        : Math.floor(peaks.length / row);
    let sum = 0;
    for (const { at } of lanes) {
      for (let i = from; i < to; i += 1) {
        sum += (peaks[i * row + at] ?? 0) ** 2;
      }
    }
    return Math.sqrt(sum / Math.max(1, to - from));
  });
};

// One block per bar and channel: a high block is loud, a missing one silent.
const picturePeaks = (
  track: Playable,
  peaks: Uint8Array,
  { w, h, dpr }: Surface,
) => {
  const known = pictures.get(peaks);
  if (known && known.width === w && known.height === h) {
    return known;
  }
  const picture = new OffscreenCanvas(w, h);
  const c = contextOf(picture);
  const size = h / CHANNELS.length;
  for (const [row, channel] of CHANNELS.entries()) {
    const loud = loudnessOf(track, peaks, channel);
    const most = Math.max(...loud, 1);
    c.fillStyle = paint(PAINTS[channel]);
    for (const [bar, x] of loud.entries()) {
      const share = x / most;
      const height =
        share < 0.06
          ? 0
          : Math.max(2 * dpr, Math.round(share * (size - 3 * dpr)));
      const left = Math.round((bar / loud.length) * w);
      const right = Math.round(((bar + 1) / loud.length) * w);
      c.fillRect(
        left,
        Math.round((row + 1) * size) - height - dpr,
        right - left - dpr,
        height,
      );
    }
  }
  pictures.set(peaks, picture);
  return picture;
};

// Without a waveform it shows how full each part is.
const FULLNESS: Record<Part, number> = {
  intro: 0.45,
  groove: 0.7,
  break: 0.25,
  build: 0.5,
  drop: 1,
  outro: 0.4,
};
const drawFullness = (
  { c, w, h, dpr }: Surface,
  { id, from, to }: Stretch,
  total: number,
) => {
  c.fillStyle = paint(id === 'break' || id === 'build' ? 'melody' : 'kick');
  for (let bar = from; bar < to; bar += 1) {
    const rise = id === 'build' ? 0.4 + (0.8 * (bar - from)) / (to - from) : 1;
    const height = h * FULLNESS[id] * 0.9 * rise;
    c.fillRect((bar / total) * w, h - height, w / total - 2 * dpr, height);
  }
};

export const drawOverview = (
  canvas: HTMLCanvasElement,
  place: {
    readonly track: Playable;
    readonly bar: number;
    readonly peaks: Uint8Array | null;
    readonly hover: number | null;
  },
) => {
  const { track, bar, peaks, hover } = place;
  const surface = surfaceOf(canvas);
  const { c, w, h, dpr } = surface;
  const { total, parts } = partsOf(track);
  if (peaks && w > 0 && h > 0) {
    c.drawImage(picturePeaks(track, peaks, surface), 0, 0);
  } else {
    c.globalAlpha = 0.75;
    for (const part of parts) {
      drawFullness(surface, part, total);
    }
    c.globalAlpha = 1;
  }
  const x = (bar / total) * w;
  c.fillStyle = 'rgb(21 21 18 / 0.6)';
  c.fillRect(0, 0, x, h);
  c.fillStyle = paint('signal');
  c.fillRect(x - dpr, 0, 2 * dpr, h);
  if (hover !== null) {
    c.fillStyle = paint('glass-text');
    c.fillRect(hover * w, 0, dpr, h);
  }
};
