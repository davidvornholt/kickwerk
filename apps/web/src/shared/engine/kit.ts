import { TRACKS } from '../music/tracks';
import type { DrumName } from '../music/types';
import {
  backbeat,
  beads,
  bell,
  brush,
  clang,
  clap,
  crash,
  darbuka,
  firework,
  hat,
  impact,
  kick,
  mutedString,
  rim,
  rollSnare,
  shaker,
  snare,
  tom,
  triplet,
  windDown,
  wood,
} from './drum-sounds';
import { randomFrom } from './synthesis';

const noise = (sr: number) => {
  const random = randomFrom(77);
  return Float32Array.from({ length: sr * 2 }, () => random() * 2 - 1);
};

const RECIPES: Record<DrumName, (sr: number) => Float32Array<ArrayBuffer>> = {
  triplet: (sr) => triplet(sr, 141),
  windDown,
  block: (sr) => wood(sr, 234),
  knock: (sr) => wood(sr, 350),
  beads,
  backbeat,
  brush: (sr) => brush(sr, 0.22),
  swell: (sr) => brush(sr, 0.44),
  mute: (sr) => mutedString(sr, 165),
  chank: (sr) => mutedString(sr, 247),
  hatC: (sr) => hat(sr, { decay: 0.026 }),
  hatC2: (sr) => hat(sr, { decay: 0.045, seed: 2, hp: 6500 }),
  hatO: (sr) => hat(sr, { decay: 0.12, k: 1.5, seed: 3, dur: 0.5 }),
  ride: (sr) =>
    hat(sr, { decay: 0.3, k: 2.3, hp: 4800, mix: 0.75, seed: 4, dur: 1.2 }),
  clap: (sr) => clap(sr),
  snare: (sr) => snare(sr),
  ghost: (sr) => snare(sr, { f: 210, noise: 0.5, decay: 0.05 }),
  bkick: (sr) =>
    kick(sr, {
      f: 62,
      top: 180,
      decay: 0.09,
      drive: 2.4,
      click: 0.8,
      tone: 3800,
    }),
  doum: (sr) => darbuka(sr),
  tek: (sr) => darbuka(sr, true),
  shaker,
  tick: (sr) => clang(sr, { f: 392, ratio: 2.67, index: 4, decay: 0.067 }),
  tom: (sr) => tom(sr),
  rim,
  clang: (sr) => clang(sr),
  clangLow: (sr) => clang(sr, { f: 170, ratio: 2.76, index: 5, decay: 0.16 }),
  roll: rollSnare,
  hands: (sr) => clap(sr, { f: 1060, tail: 0.065 }),
  crash,
  impact,
  bell: (sr) => bell(sr),
  fire1: (sr) => firework(sr, 1),
  fire2: (sr) => firework(sr, 2),
  fire3: (sr) => firework(sr, 3),
  noise,
};

export type Kit = {
  readonly drums: Record<DrumName, AudioBuffer>;
  // One kick for each track
  readonly kicks: ReadonlyArray<AudioBuffer>;
};

export const createKit = (ctx: BaseAudioContext): Kit => {
  const { sampleRate } = ctx;
  const record = (samples: Float32Array<ArrayBuffer>) => {
    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples, 0);
    return buffer;
  };
  return {
    drums: Object.fromEntries(
      Object.entries(RECIPES).map(([name, recipe]) => [
        name,
        record(recipe(sampleRate)),
      ]),
    ) as Record<DrumName, AudioBuffer>,
    kicks: TRACKS.map((track) => record(kick(sampleRate, track.kick))),
  };
};
