// The faders and what else changes how loud something is.
import { LAYERS, perLayer } from '../music/journey';
import type { Channel, Layer } from '../music/types';
import type { Core } from './core';
import { TRIM } from './mixer';
import { holdBack, setDrums, setLevel } from './recordings';
import { clamp } from './voices';

// Silent while the kick is held back
const LOW_END: ReadonlySet<Layer> = new Set(['bass', 'kick', 'rumble']);

export const applyMutes = (core: Core, t = core.ctx.currentTime) => {
  const { hardness, kickHeld, levels, mixer, mutes } = core;
  for (const { id, channel } of LAYERS) {
    const silent = mutes.has(id) || (kickHeld && LOW_END.has(id));
    const soft = channel === 'drums' ? 0.4 + 0.6 * hardness : 1;
    mixer.layers[id].gain.setTargetAtTime(
      silent ? 0 : levels[channel] * TRIM[id] * soft,
      t,
      0.008,
    );
  }
};

export const mute = (core: Core, layer: Layer) => {
  if (!core.mutes.delete(layer)) {
    core.mutes.add(layer);
  }
  applyMutes(core);
};

export const mutedLayers = ({ mutes }: Core) =>
  perLayer(({ id }) => mutes.has(id));

export const holdLowEnd = (core: Core, on: boolean, t: number) => {
  core.kickHeld = on;
  holdBack(core.recordings, on, t);
  applyMutes(core, t);
};

// Level of a mixer channel, 0 to 1
export const setChannel = (core: Core, channel: Channel, level: number) => {
  core.levels[channel] = level;
  setLevel(core.recordings, channel, level);
  applyMutes(core);
};

// 0 is gentle enough to talk over, 1 is the full club sound.
export const setHardness = (core: Core, x: number) => {
  const { ctx, mixer, recordings } = core;
  core.hardness = x;
  mixer.bright.gain.setTargetAtTime(-9 * (1 - x), ctx.currentTime, 0.05);
  mixer.punch.gain.setTargetAtTime(-6 * (1 - x), ctx.currentTime, 0.05);
  setDrums(recordings, 0.25 + 0.75 * x);
  applyMutes(core);
};

// −1 only bass, 0 neutral, 1 only treble
export const setFilter = ({ ctx, mixer }: Core, value: number) => {
  const t = ctx.currentTime;
  const x = clamp(value, -1, 1);
  const low = x < -0.04 ? 20_000 * (160 / 20_000) ** Math.abs(x) : 20_000;
  const high = x > 0.04 ? 20 * (4500 / 20) ** x : 10;
  mixer.djLow.frequency.setTargetAtTime(low, t, 0.03);
  mixer.djHigh.frequency.setTargetAtTime(high, t, 0.03);
};

export const setEcho = ({ ctx, mixer }: Core, x: number) =>
  mixer.throwSend.gain.setTargetAtTime(
    clamp(x, 0, 1) * 0.86,
    ctx.currentTime,
    0.012,
  );

export const setVolume = ({ ctx, mixer }: Core, x: number) =>
  mixer.out.gain.setTargetAtTime(0.9 * x * x, ctx.currentTime, 0.02);

export const setLiveVolume = ({ ctx, mixer }: Core, x: number) =>
  mixer.live.gain.setTargetAtTime(3.6 * x * x, ctx.currentTime, 0.02);
