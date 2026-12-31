// What the pads do: single hits, fills, and effects that last while held.
import type {
  Core,
  EffectName,
  Fill,
  FillName,
  HoldName,
  Step,
  StepReport,
} from './core';
import { filter, gain, panned, settle } from './nodes';
import { currentTonality, thirdOf } from './tonality';
import { play, tone } from './voices';

const SIXTEENTHS = 16;

const stab = (core: Core, { t, tonality, length }: Step) => {
  const { ctx, mixer } = core;
  const { root, scale } = tonality;
  const chord = gain(ctx, 1.65, filter(ctx, ['highpass', 160, -3], mixer.pads));
  chord.connect(gain(ctx, 0.22, mixer.reverbIn));
  // Keep the chord's own echoes audible even just after stopping. Each repeat
  // is darker and crosses to the other side of the stereo field.
  let tail = filter(ctx, ['highpass', 260, -3]);
  chord.connect(tail);
  for (let i = 0; i < 4; i += 1) {
    const tap = ctx.createDelay(0.5);
    tap.delayTime.value = length * 3;
    tail.connect(tap);
    tail = filter(ctx, ['lowpass', 2400 - i * 440, -3]);
    tap.connect(tail);
    panned(ctx, i % 2 ? -0.42 : 0.42, tail).connect(
      gain(ctx, 0.69 * 0.55 ** i, mixer.pads),
    );
  }
  // Open voicing, with the third on top. The own tracks and the recordings
  // store their roots in different octaves, so put both in the same register.
  const third = thirdOf(scale);
  const seventh = scale.includes(10) ? 10 : 11;
  for (const [i, n] of [0, 7, seventh, 12 + third].entries()) {
    tone(core, {
      sound: 'dub',
      midi: 48 + (root % 12) + n,
      t,
      to: chord,
      vel: 0.78 - i * 0.05,
      dur: 0.11,
      open: 0.57,
      send: 0,
    });
  }
};

// The last strokes of a roll are twice as fast.
const FAST_STROKES = 4;

const strike = (
  core: Core,
  t: number,
  { left, count, length }: Record<'count' | 'left' | 'length', number>,
  color: BiquadFilterNode,
) => {
  const x = (count - left) / count;
  color.frequency.linearRampToValueAtTime(2700 + x * 5900, t);
  const vol = 0.12 + 0.21 * x;
  const rate = 0.92 + 0.27 * x;
  play(core, 'roll', t, {
    vol: vol * (left % 2 ? 0.72 : 1),
    to: color,
    rate,
    pan: -0.12,
  });
  if (left <= FAST_STROKES) {
    play(core, 'roll', t + length / 2, {
      vol: vol * 0.6,
      to: color,
      rate: rate * 1.04,
      pan: 0.14,
    });
  }
};

const FILL_FADE = 0.024;

// Drives the fill from actual sixteenths, including across jumps or tempo
// changes. The scheduler reaches the downbeat in time to fade into it.
const startFill = (
  core: Core,
  name: FillName,
  start: number,
  count: number,
): Fill => {
  const { ctx, kit, mixer, fills } = core;
  const bus = gain(ctx, 1, mixer.pads);
  const sweep = name === 'riser';
  const color = filter(
    ctx,
    sweep ? ['bandpass', 430, 0.9] : ['lowpass', 3000, -3],
    bus,
  );
  const noise = sweep ? ctx.createBufferSource() : null;
  if (noise) {
    noise.buffer = kit.drums.noise;
    noise.loop = true;
    noise.connect(color);
    noise.start(start);
    bus.gain.setValueAtTime(0, start);
  }
  const end = (t: number, interrupted = false) => {
    if (interrupted) {
      bus.gain.cancelAndHoldAtTime(t - FILL_FADE);
    } else {
      bus.gain.linearRampToValueAtTime(sweep ? 0.29 : 1, t - FILL_FADE);
    }
    bus.gain.linearRampToValueAtTime(0, t);
    noise?.stop(t);
    fills.delete(name);
  };
  let left = count;
  const advance = (t: number, length: number) => {
    if (left === 0) {
      end(t);
      return;
    }
    if (sweep) {
      const x = (count - left) / count;
      color.frequency.exponentialRampToValueAtTime(430 * 15 ** x, t);
      bus.gain.linearRampToValueAtTime(0.29 * x ** 1.15, t);
    } else {
      strike(core, t, { left, count, length }, color);
    }
    left -= 1;
  };
  return { advance, end };
};

const chop = ({ mixer }: Core, { t, length }: Step) => {
  mixer.gate.gain.setTargetAtTime(1, t, 0.002);
  mixer.gate.gain.setTargetAtTime(0.04, t + length * 0.5, 0.006);
};

// The scheduled steps that are kept. The next one is beyond the live lookahead.
const KEPT_STEPS = 4;

// Runs for every sixteenth that is scheduled, whatever plays.
export const passStep = (core: Core, t: number, report: StepReport) => {
  const { grid, fills, waiting, listeners } = core;
  const length = report.barSeconds / SIXTEENTHS;
  const step = {
    t,
    sixteenth: report.sixteenth,
    length,
    tonality: currentTonality(core, report),
  };
  grid.push(step);
  if (grid.length > KEPT_STEPS) {
    grid.shift();
  }
  for (const fill of fills.values()) {
    fill.advance(t, length);
  }
  if (core.gated) {
    chop(core, step);
  }
  for (const [name, { fits, fire }] of waiting) {
    if (fits(step.sixteenth)) {
      waiting.delete(name);
      fire(step);
    }
  }
  listeners.onStep(t, report);
};

const onBeat = (sixteenth: number) => sixteenth % 4 === 0;
const onOne = (sixteenth: number) => sixteenth === 0;
const FITS: Record<EffectName, (sixteenth: number) => boolean> = {
  crash: onOne,
  impact: onOne,
  clap: (sixteenth) => sixteenth === 4 || sixteenth === 12,
  stab: (sixteenth) => [0, 6, 10].includes(sixteenth),
  roll: onBeat,
  riser: onBeat,
};

const whenFit = (
  core: Core,
  name: EffectName | HoldName,
  fits: (sixteenth: number) => boolean,
  fire: (step: Step) => void,
) => {
  const { ctx, st, grid, waiting } = core;
  const now = ctx.currentTime;
  if (!st.playing) {
    fire({
      t: now,
      sixteenth: 0,
      length: 15 / st.bpm,
      tonality: currentTonality(core),
    });
    return;
  }
  const step = grid.find((x) => x.t >= now && fits(x.sixteenth));
  if (step) {
    fire(step);
  } else {
    waiting.set(name, { fits, fire });
  }
};

// Holding starts on a beat. Letting go again before that leaves everything as
// it was.
const hold = (
  core: Core,
  name: HoldName,
  { on, until }: { on: boolean; until: (sixteenth: number) => boolean },
  apply: (on: boolean, t: number) => void,
) => {
  const { held, holds, waiting } = core;
  held.set(name, apply);
  waiting.delete(name);
  if ((holds.get(name) ?? false) !== on) {
    whenFit(core, name, on ? onBeat : until, ({ t }) => {
      holds.set(name, on);
      apply(on, t);
    });
  }
};

// Ends everything that is held, runs or waits.
export const letGo = ({ fills, held, holds, waiting }: Core, t: number) => {
  waiting.clear();
  for (const fill of fills.values()) {
    fill.end(t, true);
  }
  for (const [name, on] of holds) {
    if (on) {
      holds.set(name, false);
      held.get(name)?.(false, t);
    }
  }
};

const BAR_STEPS = 16;
const HALF_BAR = 8;

const fillUp = (core: Core, name: FillName, { t, sixteenth, length }: Step) => {
  const { fills, grid, st } = core;
  // Late in a bar it takes in the following one too, for at least eight
  // strokes.
  const count = (sixteenth <= HALF_BAR ? BAR_STEPS : 2 * BAR_STEPS) - sixteenth;
  const fill = startFill(core, name, t, count);
  if (st.playing) {
    fills.set(name, fill);
    for (const step of grid) {
      if (step.t >= t) {
        fill.advance(step.t, step.length);
      }
    }
  } else {
    for (let i = 0; i <= count; i += 1) {
      fill.advance(t + i * length, length);
    }
  }
};

const HITS: Record<EffectName, (core: Core, step: Step) => void> = {
  roll: (core, step) => fillUp(core, 'roll', step),
  riser: (core, step) => fillUp(core, 'riser', step),
  stab,
  crash: (core, { t }) =>
    play(core, 'crash', t, { vol: 0.39, to: core.mixer.pads, rev: 0.3 }),
  impact: (core, { t }) =>
    play(core, 'impact', t, { vol: 0.28, to: core.mixer.pads, rev: 0.28 }),
  clap: (core, { t }) => {
    const to = core.mixer.pads;
    play(core, 'hands', t, { vol: 0.32, to, rev: 0.23, dly: 0.16, pan: -0.2 });
    play(core, 'clap', t + 0.009, { vol: 0.2, to, rate: 1.09, pan: 0.3 });
  },
};

export const hit = (core: Core, name: EffectName) =>
  whenFit(core, name, FITS[name], (step) => {
    const runs = (name === 'roll' || name === 'riser') && core.fills.has(name);
    if (!runs) {
      HITS[name](core, step);
      core.listeners.onHit(step.t, name);
    }
  });

// The kick comes back on the first beat of a bar.
export const holdKick = (
  core: Core,
  on: boolean,
  apply: (on: boolean, t: number) => void,
) => hold(core, 'kick', { on, until: onOne }, apply);

// Repeats the last `part` of a bar.
export const stutter = (core: Core, on: boolean, part = 8) => {
  const { mixer, st } = core;
  hold(core, 'stutter', { on, until: onBeat }, (x, t) => {
    if (x) {
      mixer.stutterLine.delayTime.setValueAtTime(240 / st.bpm / part, t);
    }
    for (const node of [mixer.stutterIn, mixer.stutterDry]) {
      node.gain.setTargetAtTime(x ? 0 : 1, t, 0.004);
    }
    for (const node of [mixer.stutterFeedback, mixer.stutterWet]) {
      node.gain.setTargetAtTime(x ? 1 : 0, t, 0.004);
    }
  });
};

export const gate = (core: Core, on: boolean) =>
  hold(core, 'gate', { on, until: onBeat }, (x, t) => {
    core.gated = x;
    settle(core.mixer.gate.gain, 1, t);
    if (x) {
      for (const step of core.grid) {
        if (step.t >= t) {
          chop(core, step);
        }
      }
    }
  });
