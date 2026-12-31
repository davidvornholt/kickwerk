import type { DrumName, SynthName } from '../music/types';
import type { Core } from './core';
import { filter, gain, panned } from './nodes';
import { curve } from './synthesis';
import { SYNTHS, type Synth } from './synths';

export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export const clamp = (x: number, low: number, high: number) =>
  Math.min(high, Math.max(low, x));

// How late a hit may be before it stays silent
const LATE = 0.04;

export const play = (
  { ctx, kit, mixer }: Core,
  sound: AudioBuffer | DrumName,
  t: number,
  options: {
    readonly vol: number;
    readonly to: AudioNode;
    readonly rate?: number;
    readonly pan?: number;
    readonly rev?: number;
    readonly dly?: number;
    readonly offset?: number;
  },
) => {
  const { vol, to, rate = 1, pan = 0, rev = 0, dly = 0, offset = 0 } = options;
  const source = ctx.createBufferSource();
  source.buffer = typeof sound === 'string' ? kit.drums[sound] : sound;
  source.playbackRate.value = rate;
  // After the page was blocked, missed hits stay silent instead of sounding
  // all at once.
  const level = gain(ctx, t < ctx.currentTime - LATE ? 0 : vol);
  source.connect(level);
  const tail = pan ? panned(ctx, pan, level) : level;
  tail.connect(to);
  if (rev) {
    tail.connect(gain(ctx, rev, mixer.reverbIn));
  }
  if (dly) {
    tail.connect(gain(ctx, dly, mixer.delayIn));
  }
  source.start(t, offset);
};

const driveCurve = ({ drives }: Core, drive: number) => {
  const known = drives.get(drive);
  if (known) {
    return known;
  }
  const made = curve((x) => Math.tanh(drive * x) / Math.tanh(drive));
  drives.set(drive, made);
  return made;
};

type Note = {
  readonly sound: SynthName;
  readonly midi: number;
  readonly t: number;
  readonly to: AudioNode;
  // Without it the note sounds until the returned stop() is called.
  readonly dur?: number;
  readonly vel?: number;
  readonly open?: number;
  readonly pan?: number;
  // The note it slides from
  readonly from?: number;
  // How much of the sound's own reverb and echo it gets
  readonly send?: number;
  readonly bend?: AudioNode;
};

// These sound rounder through a second filter.
const TWICE_FILTERED: ReadonlySet<SynthName> = new Set(['acid', 'dub', 'roll']);

// The filter that opens at the start of a note, and the sound's distortion
const shapeNote = (core: Core, { sound, t, vel = 0.8, open = 0.5 }: Note) => {
  const { ctx } = core;
  const synth = SYNTHS[sound];
  const o = 0.35 + open * 1.5;
  const low = clamp(synth.base * o, 60, 15_000);
  const high = clamp(synth.peak * o * (0.6 + vel * 0.5), 80, 18_000);
  const first = filter(ctx, ['lowpass', high, synth.q]);
  first.frequency.setValueAtTime(high, t);
  first.frequency.setTargetAtTime(low, t + synth.a, synth.fd / 1.6);
  let last: AudioNode = first;
  if (TWICE_FILTERED.has(sound)) {
    const second = filter(ctx, ['lowpass', high, 0.8]);
    second.frequency.setValueAtTime(high * 1.3, t);
    second.frequency.setTargetAtTime(low * 1.6, t + synth.a, synth.fd / 1.6);
    last.connect(second);
    last = second;
  }
  if (synth.drive) {
    const shape = ctx.createWaveShaper();
    shape.curve = driveCurve(core, synth.drive);
    shape.oversample = '2x';
    last.connect(shape);
    last = shape;
  }
  return { first, last };
};

const setPitch = (
  frequency: AudioParam,
  synth: Synth,
  { midi, t, from }: Note,
) => {
  const f = hertz(midi);
  if (from !== undefined) {
    frequency.setValueAtTime(hertz(from), t);
    frequency.exponentialRampToValueAtTime(f, t + 0.06);
  } else if (synth.bend) {
    frequency.setValueAtTime(f * 2 ** (synth.bend / 12), t);
    frequency.exponentialRampToValueAtTime(f, t + (synth.bendTime ?? 0.045));
  } else {
    frequency.value = f;
  }
};

const modulate = (
  ctx: BaseAudioContext,
  frequency: AudioParam,
  ratio: number,
  { midi, t, vel = 0.8, open = 0.5, bend }: Note,
) => {
  const f = hertz(midi);
  const modulator = ctx.createOscillator();
  modulator.frequency.value = f * ratio;
  const depth = gain(ctx, 0);
  depth.connect(frequency);
  depth.gain.setValueAtTime(f * (0.6 + 4 * open) * vel, t);
  depth.gain.exponentialRampToValueAtTime(0.01 * f, t + 0.18);
  bend?.connect(modulator.detune);
  modulator.connect(depth);
  modulator.start(t);
  return modulator;
};

const startOscillators = (
  ctx: BaseAudioContext,
  synth: Synth,
  note: Note,
  to: AudioNode,
) =>
  synth.osc.flatMap(([wave, cents, level], i) => {
    const started: Array<OscillatorNode> = [];
    const oscillator = ctx.createOscillator();
    oscillator.type = wave;
    oscillator.detune.value = cents;
    setPitch(oscillator.frequency, synth, note);
    if (synth.fm && i === 0) {
      started.push(modulate(ctx, oscillator.frequency, synth.fm, note));
    }
    note.bend?.connect(oscillator.detune);
    const out = gain(ctx, level);
    oscillator.connect(out);
    if (synth.wide) {
      const side = i % 2 ? 1 : -1;
      panned(ctx, cents ? synth.wide * side : 0, out).connect(to);
    } else {
      out.connect(to);
    }
    oscillator.start(note.t);
    started.push(oscillator);
    return started;
  });

export const tone = (core: Core, note: Note) => {
  const { ctx, mixer } = core;
  const { sound, t, to, dur, vel = 0.8, pan = 0, send = 1, bend } = note;
  const synth = SYNTHS[sound];
  const amp = ctx.createGain();
  const peak = synth.gain * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + synth.a);
  amp.gain.setTargetAtTime(peak * synth.s, t + synth.a, synth.d / 2.5);
  const { first, last } = shapeNote(core, note);
  last.connect(amp);
  const oscillators = startOscillators(ctx, synth, note, first);
  const tail = pan ? panned(ctx, pan, amp) : amp;
  tail.connect(to);
  if (synth.rev) {
    tail.connect(gain(ctx, synth.rev * send, mixer.reverbIn));
  }
  if (synth.dly) {
    tail.connect(gain(ctx, synth.dly * send, mixer.delayIn));
  }
  const stop = (when: number) => {
    amp.gain.cancelAndHoldAtTime(when);
    amp.gain.setTargetAtTime(0, when, synth.r / 3);
    for (const oscillator of oscillators) {
      oscillator.stop(when + synth.r * 2 + 0.05);
    }
  };
  if (dur !== undefined) {
    stop(t + dur);
  }
  oscillators[0].addEventListener('ended', () => {
    for (const oscillator of oscillators) {
      bend?.disconnect(oscillator.detune);
    }
    amp.disconnect();
    tail.disconnect();
  });
  return { stop };
};

export const pad = (
  { ctx, mixer }: Core,
  notes: ReadonlyArray<number>,
  t: number,
  options: {
    readonly dur: number;
    readonly open: number;
    readonly vol?: number;
  },
) => {
  const { dur, open, vol = 0.075 } = options;
  const low = filter(ctx, ['lowpass', 300, 1.2]);
  low.frequency.setValueAtTime(260 + 300 * open, t);
  low.frequency.linearRampToValueAtTime(500 + 3200 * open, t + dur * 0.6);
  low.frequency.linearRampToValueAtTime(400 + 1500 * open, t + dur + 0.5);
  const level = gain(ctx, 0, mixer.layers.pad);
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(vol, t + Math.min(0.9, dur * 0.3));
  level.gain.setValueAtTime(vol, t + dur);
  level.gain.linearRampToValueAtTime(0, t + dur + 0.7);
  low.connect(level);
  level.connect(gain(ctx, 0.7, mixer.reverbIn));
  for (const [i, midi] of notes.entries()) {
    for (const [cents, side] of [
      [-12, -0.7],
      [11, 0.7],
    ]) {
      const oscillator = ctx.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.value = hertz(midi);
      oscillator.detune.value = cents + i;
      panned(ctx, side, oscillator).connect(low);
      oscillator.start(t);
      oscillator.stop(t + dur + 0.75);
    }
  }
};
