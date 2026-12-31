import type { Core } from './core';
import { filter, gain } from './nodes';

const createNoise = ({ ctx, kit }: Core) => {
  const source = ctx.createBufferSource();
  source.buffer = kit.drums.noise;
  source.loop = true;
  return source;
};

export const riser = (core: Core, t: number, dur: number, peak = 0.2) => {
  const { ctx, mixer, rises } = core;
  const source = createNoise(core);
  const band = filter(ctx, ['bandpass', 400, 1.6]);
  band.frequency.setValueAtTime(350, t);
  band.frequency.exponentialRampToValueAtTime(9000, t + dur);
  const level = gain(ctx, 0, mixer.fx);
  level.gain.setValueAtTime(0.0001, t);
  level.gain.exponentialRampToValueAtTime(peak, t + dur - 0.03);
  level.gain.linearRampToValueAtTime(0, t + dur);
  source.connect(band);
  band.connect(level);
  level.connect(gain(ctx, 0.3, mixer.reverbIn));
  source.start(t);
  source.stop(t + dur + 0.02);
  rises.add((at) => {
    if (at < t + dur - 0.05) {
      level.gain.cancelAndHoldAtTime(at);
      level.gain.linearRampToValueAtTime(0, at + 0.03);
      source.stop(at + 0.04);
    }
  });
};

// Ends every rising noise, also one that is still to come.
export const calm = ({ rises }: Core, t: number) => {
  for (const end of rises) {
    end(t);
  }
  rises.clear();
};

export const fall = (core: Core, t: number, dur: number) => {
  const { ctx, mixer } = core;
  const source = createNoise(core);
  const low = filter(ctx, ['lowpass', 8000, 1]);
  low.frequency.setValueAtTime(8000, t);
  low.frequency.exponentialRampToValueAtTime(200, t + dur);
  const level = gain(ctx, 0, mixer.fx);
  level.gain.setValueAtTime(0.11, t);
  level.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  source.connect(low);
  low.connect(level);
  source.start(t);
  source.stop(t + dur);
};
