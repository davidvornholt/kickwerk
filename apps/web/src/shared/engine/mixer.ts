import { LAYERS, perLayer } from '../music/journey';
import type { Layer } from '../music/types';
import { filter, gain, meter, shaper } from './nodes';
import { reverberation } from './synthesis';

// Mix level of each layer, set from measured spectra of test renders.
export const TRIM: Record<Layer, number> = {
  kick: 0.86,
  rumble: 0.9,
  bass: 0.9,
  hats: 2.3,
  perc: 1.55,
  brk: 1.15,
  seq: 1.75,
  hook: 1.75,
  stab: 1.75,
  pad: 1.1,
};

export const FIRST_ECHO_BPM = 138;

// The end of the chain never exceeds 0.89 (−1 dBFS).
const ceiling = (x: number) => {
  const a = Math.abs(x);
  const k = 0.7;
  return (
    Math.sign(x) *
    0.89 *
    (a < k ? a : k + (1 - k) * Math.tanh((a - k) / (1 - k)))
  );
};

const createCompressor = (ctx: BaseAudioContext, to: AudioNode) => {
  const node = ctx.createDynamicsCompressor();
  node.threshold.value = -9;
  node.ratio.value = 5;
  node.knee.value = 6;
  node.attack.value = 0.004;
  node.release.value = 0.09;
  node.connect(to);
  return node;
};

// Built from its end backwards
const createMaster = (ctx: BaseAudioContext) => {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.connect(ctx.destination);
  const out = gain(ctx, 0.9, shaper(ctx, ceiling, analyser, 'none'));
  // "Härte" turns these two down together with the drums.
  const bright = filter(
    ctx,
    ['highshelf', 3500, 0.7],
    createCompressor(ctx, out),
  );
  const punch = filter(ctx, ['lowshelf', 110, 0.7], bright);
  // Below 33 Hz a home speaker only moves air it can't turn into sound.
  const guard = filter(ctx, ['highpass', 33, 0.7], punch);
  const stutterDry = gain(ctx, 1, guard);
  const stutterWet = gain(ctx, 0, guard);
  const stutterLine = ctx.createDelay(1);
  const stutterIn = gain(ctx, 1, stutterLine);
  const stutterFeedback = gain(ctx, 0, stutterLine);
  stutterLine.connect(stutterFeedback);
  stutterLine.connect(stutterWet);
  const gate = gain(ctx, 1, stutterDry);
  gate.connect(stutterIn);
  const djHigh = filter(ctx, ['highpass', 10, 0.9], gate);
  const djLow = filter(ctx, ['lowpass', 20_000, 0.9], djHigh);
  // Moved by the arrangement, not by the player
  const sweep = filter(ctx, ['highpass', 10, 0.8], djLow);
  const pre = gain(ctx, 0.8, sweep);
  return {
    analyser,
    out,
    bright,
    punch,
    stutterDry,
    stutterWet,
    stutterLine,
    stutterIn,
    stutterFeedback,
    gate,
    djHigh,
    djLow,
    sweep,
    pre,
  };
};

const createRooms = (ctx: BaseAudioContext, pre: AudioNode) => {
  const reverb = ctx.createConvolver();
  reverb.normalize = false;
  reverb.buffer = reverberation(ctx, {
    dur: 2.6,
    decay: 0.55,
    tone: 5200,
    hp: 250,
    seed: 4,
    pre: 0.012,
  });
  const music = gain(ctx, 1, pre); // ducked by the kick
  reverb.connect(gain(ctx, 0.9, music));
  const reverbIn = gain(ctx, 1, reverb);
  const delay = ctx.createDelay(2);
  // The echo's only feedback path. Both filters are flat or attenuating, so
  // every repeat loses at least 6 dB.
  delay.delayTime.value = 45 / FIRST_ECHO_BPM; // dotted eighth
  const delayIn = filter(ctx, ['highpass', 310, -3], delay);
  const delayOut = gain(ctx, 1);
  delay.connect(filter(ctx, ['lowpass', 3600, -3], delayOut));
  delayOut.connect(gain(ctx, 0.5, delayIn));
  delayOut.connect(gain(ctx, 0.85, music));
  delayOut.connect(gain(ctx, 0.16, reverbIn));
  return { music, reverbIn, delay, delayIn, delayOut };
};

// The kick through a dark room, distorted, and pushed away while the kick plays.
const createRumble = (ctx: BaseAudioContext, to: AudioNode) => {
  const rumble = gain(ctx, 0, to);
  const rumbleDuck = gain(ctx, 1, rumble);
  const shape = shaper(ctx, (x) => Math.tanh(3 * x) * 0.6, rumbleDuck);
  const second = filter(ctx, ['lowpass', 105, 0.8], shape);
  const first = filter(ctx, ['lowpass', 125, 0.8], second);
  const rumbleIn = ctx.createConvolver();
  rumbleIn.normalize = false;
  rumbleIn.buffer = reverberation(ctx, {
    dur: 1.2,
    decay: 0.26,
    tone: 500,
    hp: 28,
    seed: 9,
    pre: 0.03,
  });
  rumbleIn.connect(gain(ctx, 2.2, first));
  return { rumble, rumbleDuck, rumbleIn };
};

const BEFORE_THE_DUCK: ReadonlySet<Layer> = new Set([
  'brk',
  'hats',
  'kick',
  'perc',
]);

export const createMixer = (ctx: BaseAudioContext) => {
  const master = createMaster(ctx);
  const { pre, sweep } = master;
  const rooms = createRooms(ctx, pre);
  const { music, reverbIn, delayIn } = rooms;
  const layers = perLayer(({ id }) =>
    gain(ctx, TRIM[id], BEFORE_THE_DUCK.has(id) ? pre : music),
  );
  const live = gain(ctx, 1);
  // Leaves the low end to the track. Past `pre`, so you can play while the
  // sequencer is stopped.
  live.connect(filter(ctx, ['highpass', 190, 0.6], sweep));
  const fx = gain(ctx, 1, pre);
  // One meter per channel of the mixer, for the synths and the recordings alike
  const meters = {
    drums: meter(ctx),
    bass: meter(ctx),
    melody: meter(ctx),
    live: meter(ctx, live),
  };
  for (const { id, channel } of LAYERS) {
    layers[id].connect(meters[channel]);
  }
  // One meter per layer for the waveform display
  const lanes = {
    ...perLayer(({ id }) => meter(ctx, layers[id])),
    fx: meter(ctx, fx),
  };
  // Tap the dry channels. Sending `pre` would feed the entire reverb and delay
  // back through themselves. Leave the low end and most of the drums dry.
  const throwSend = gain(ctx, 0);
  meters.melody.connect(throwSend);
  meters.drums.connect(
    filter(ctx, ['highpass', 680, -3], gain(ctx, 0.68, throwSend)),
  );
  throwSend.connect(delayIn);
  throwSend.connect(gain(ctx, 0.09, reverbIn));
  return {
    ...master,
    ...rooms,
    ...createRumble(ctx, layers.rumble),
    layers,
    live,
    fx,
    meters,
    lanes,
    throwSend,
    // Recordings are already mastered, so they skip `pre`.
    recordings: gain(ctx, 1, sweep),
    // The pads stay playable while stopping has faded the sequencer out.
    pads: gain(ctx, 0.8, sweep),
  };
};

export type Mixer = ReturnType<typeof createMixer>;
