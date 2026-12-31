import { curve } from './synthesis';

export const gain = (ctx: BaseAudioContext, value: number, to?: AudioNode) => {
  const node = ctx.createGain();
  node.gain.value = value;
  if (to) {
    node.connect(to);
  }
  return node;
};

// For low-pass and high-pass filters the browser takes Q in decibels.
export const filter = (
  ctx: BaseAudioContext,
  [type, frequency, q]: readonly [BiquadFilterType, number, number],
  to?: AudioNode,
) => {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  if (to) {
    node.connect(to);
  }
  return node;
};

export const shaper = (
  ctx: BaseAudioContext,
  shape: (x: number) => number,
  to: AudioNode,
  oversample: OverSampleType = '2x',
) => {
  const node = ctx.createWaveShaper();
  node.curve = curve(shape);
  node.oversample = oversample;
  node.connect(to);
  return node;
};

export const panned = (ctx: BaseAudioContext, pan: number, from: AudioNode) => {
  const node = ctx.createStereoPanner();
  node.pan.value = pan;
  from.connect(node);
  return node;
};

export const meter = (ctx: BaseAudioContext, from?: AudioNode) => {
  const node = ctx.createAnalyser();
  node.fftSize = 1024;
  from?.connect(node);
  return node;
};

// Glides back to the full sound after a filter has moved.
export const settle = (param: AudioParam, value: number, t: number) => {
  param.cancelScheduledValues(t);
  param.setTargetAtTime(value, t, 0.003);
};
