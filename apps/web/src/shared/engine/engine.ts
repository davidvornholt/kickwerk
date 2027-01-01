import { barCount } from '../music/journey';
import { TRACKS } from '../music/tracks';
import type { Channel, Layer, Part, Recording } from '../music/types';
import { enter, setSpace, setTrack } from './arrangement';
import {
  clearQueue,
  type Core,
  createCore,
  type EffectName,
  type Listeners,
} from './core';
import { joinCount } from './countdown';
import { enterDeck, leaveDeck, prune } from './decks';
import { gate, hit, holdKick, letGo, stutter } from './effects';
import { dropEnding, ENDING_BARS } from './ending';
import {
  holdLowEnd,
  mute,
  mutedLayers,
  setChannel,
  setEcho,
  setFilter,
  setHardness,
  setLiveVolume,
  setVolume,
} from './levels';
import { calm } from './noises';
import { createRecordings, isReady, load } from './recordings';
import type { Lead } from './synths';
import { endMix } from './transition';
import { tick } from './transport';
import { clamp, tone } from './voices';

const start = (core: Core, t: number) => {
  const { mixer, st } = core;
  setTrack(core, st.track, t);
  st.bpm = st.target;
  setSpace(core, t);
  st.next = t;
  st.playing = true;
  st.run += 1;
  mixer.pre.gain.cancelScheduledValues(0);
  enter(core, st.section, t);
};

const startDeck = (core: Core, i: number, t: number, bar: number) => {
  const { mixer, st } = core;
  st.next = t;
  st.playing = true;
  st.run += 1;
  mixer.pre.gain.cancelScheduledValues(0);
  mixer.pre.gain.setTargetAtTime(0.8, t, 0.01);
  enterDeck(core, i, t, clamp(bar, 0, barCount(core.recordings.tracks[i]) - 1));
};

const stop = (core: Core) => {
  const { ctx, grid, mixer, st } = core;
  const t = ctx.currentTime;
  core.ending = null;
  endMix(core, t);
  st.now = false;
  st.back = false;
  st.playing = false;
  st.phase = null;
  clearQueue(st);
  if (st.deck) {
    leaveDeck(core, t, 0.1);
  }
  if (st.section === 'deck' || st.section === 'mix') {
    st.section = 'groove';
  }
  // Fade the ringing sounds out and open up again once they are over.
  grid.length = 0;
  letGo(core, t + 0.03);
  calm(core, t);
  mixer.pre.gain.cancelScheduledValues(t);
  mixer.pre.gain.setTargetAtTime(0, t, 0.06);
  mixer.pre.gain.setTargetAtTime(0.8, t + 10, 0.1);
  mixer.sweep.frequency.cancelScheduledValues(t);
  mixer.sweep.frequency.setTargetAtTime(10, t, 0.05);
};

// Drops what was asked for. A transition can be taken back while the old track
// still plays.
const cancel = (core: Core) => {
  const { ctx, st } = core;
  dropEnding(core, ctx.currentTime);
  clearQueue(st);
  st.now = false;
  st.back = st.mix !== null;
};

// What cancel() would take back: a track, a part, the ending, or nothing.
const isPending = ({ ending, st }: Core) =>
  ending !== null ||
  st.queueDeck !== null ||
  st.queueTrack !== null ||
  st.queueSection !== null ||
  (st.mix !== null && st.section !== 'mix' && !st.back);

// Asks for the ending. Not during the countdown, which nothing may take away.
const finish = (core: Core) => {
  const { ctx, st } = core;
  if (core.ending !== null) {
    dropEnding(core, ctx.currentTime);
  } else if (!st.phase) {
    clearQueue(st);
    st.now = false;
    core.ending = -1;
  }
};

const chooseRecording = async (core: Core, i: number) => {
  const { ctx, recordings, st } = core;
  if (st.phase) {
    return;
  }
  // Asking for the same track again takes the request back, and the playing
  // one stays.
  if ([st.deck?.i, st.queueDeck, st.mix?.deck].includes(i)) {
    cancel(core);
    return;
  }
  dropEnding(core, ctx.currentTime);
  st.back = false;
  st.now = false;
  st.queueTrack = null;
  st.queueDeck = i;
  prune(core);
  await load(recordings, i);
};

const chooseTrack = (core: Core, i: number) => {
  const { ctx, st } = core;
  if (st.phase) {
    return;
  }
  const plays = !st.deck && st.track === i && st.section !== 'mix';
  if (plays || st.queueTrack === i || st.mix?.track === i) {
    cancel(core);
    return;
  }
  dropEnding(core, ctx.currentTime);
  st.back = false;
  st.now = false;
  st.queueDeck = null;
  st.queueTrack = i;
};

// `place` picks one of several parts of the kind: its first bar in recording
// number `from`, its place in the journey otherwise.
const choosePart = (
  core: Core,
  part: Part,
  place: number | null,
  from: number | null,
) => {
  const { ctx, st } = core;
  if (st.phase) {
    return;
  }
  const again = st.queueSection === part && st.queuePart === place;
  dropEnding(core, ctx.currentTime);
  st.queueSection = again ? null : part;
  st.queuePart = again ? null : place;
  st.queueFrom = from;
};

// Jumps by whole bars at the next sixteenth.
const seek = (core: Core, bars: number) => {
  const { ctx, st } = core;
  if (!(st.mix || st.phase)) {
    dropEnding(core, ctx.currentTime);
    st.seek = (st.seek ?? 0) + bars;
  }
};

// How far the clocks may drift apart during the countdown
const DRIFT = 0.1;

// Also corrects the time during the countdown, when the audio clock has stood
// still.
const armMidnight = (core: Core, time: number) => {
  const { st } = core;
  const { midnight, phase } = st;
  if (phase && midnight !== null && Math.abs(time - midnight) < DRIFT) {
    return;
  }
  st.midnight = time;
  if (phase === 'count') {
    joinCount(core, time);
  }
};

const disarm = (core: Core) => {
  const { ctx, st } = core;
  st.midnight = null;
  if (st.phase) {
    st.phase = null;
    calm(core, ctx.currentTime);
    st.queueSection = 'drop';
    st.queuePart = null;
    st.now = true;
    st.target = TRACKS[st.track].bpm;
  }
};

const createTransportControls = (core: Core) => ({
  tick: (until: number) => tick(core, until),
  start: (t: number) => start(core, t),
  startDeck: (i: number, t: number, bar = 0) => startDeck(core, i, t, bar),
  stop: () => stop(core),
  finish: () => finish(core),
  // Bars left of the ending, more than eight while it waits, or nothing
  barsLeft: () => (core.ending === null ? null : ENDING_BARS - core.ending),
  chooseRecording: (i: number) => chooseRecording(core, i),
  chooseTrack: (i: number) => chooseTrack(core, i),
  choosePart: (
    part: Part,
    place: number | null = null,
    from: number | null = null,
  ) => choosePart(core, part, place, from),
  cancel: () => cancel(core),
  // Skips the wait and the transition: what was asked for comes with the next
  // bar.
  hurry: () => {
    if (isPending(core) || core.st.mix) {
      core.st.now = true;
    }
  },
  isPending: () => isPending(core),
  seek: (bars: number) => seek(core, bars),
  armMidnight: (time: number) => armMidnight(core, time),
  disarm: () => disarm(core),
});

const createMixerControls = (core: Core) => ({
  setChannel: (channel: Channel, level: number) =>
    setChannel(core, channel, level),
  mute: (layer: Layer) => mute(core, layer),
  mutedLayers: () => mutedLayers(core),
  setFilter: (x: number) => setFilter(core, x),
  setEcho: (x: number) => setEcho(core, x),
  setHardness: (x: number) => setHardness(core, x),
  setVolume: (x: number) => setVolume(core, x),
  setLiveVolume: (x: number) => setLiveVolume(core, x),
});

const createPads = (core: Core) => ({
  hit: (name: EffectName) => hit(core, name),
  holdKick: (on: boolean) =>
    holdKick(core, on, (x, t) => holdLowEnd(core, x, t)),
  stutter: (on: boolean, part?: number) => stutter(core, on, part),
  gate: (on: boolean) => gate(core, on),
  isWaiting: (name: EffectName | 'gate' | 'kick' | 'stutter') =>
    core.waiting.has(name),
  isHolding: () => [...core.holds.values()].some(Boolean),
  note: (
    sound: Lead,
    midi: number,
    { vel, bend }: { readonly vel: number; readonly bend?: AudioNode },
  ) =>
    tone(core, {
      sound,
      midi,
      t: core.ctx.currentTime,
      to: core.mixer.live,
      vel,
      open: 0.75,
      bend,
    }),
});

const silent: Listeners = { onStep: () => undefined, onHit: () => undefined };

export const createEngine = (
  ctx: BaseAudioContext,
  listeners: Partial<Listeners> = {},
) => {
  const core = createCore(ctx, { ...silent, ...listeners });
  return {
    st: core.st,
    analyser: core.mixer.analyser,
    meters: core.mixer.meters,
    lanes: core.mixer.lanes,
    // Hands over the recordings. `keepAll` never drops one from memory.
    attach: (tracks: ReadonlyArray<Recording>, keepAll = false) => {
      const { meters, recordings: to } = core.mixer;
      core.recordings = createRecordings(ctx, tracks, { to, meters, keepAll });
    },
    load: (i: number) => load(core.recordings, i),
    isReady: (i: number) => isReady(core.recordings, i),
    ...createTransportControls(core),
    ...createMixerControls(core),
    ...createPads(core),
  };
};

export type Engine = ReturnType<typeof createEngine>;
