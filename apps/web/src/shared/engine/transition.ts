// Transitions take eight bars and work like a DJ's. First the new track's drums
// come in without their low end over the old track. After two bars the kicks
// change over and the old drums leave. The old melody goes last, into an echo.
// When the tempos differ, the new drums then slide to their own tempo alone,
// and they lead straight into the place where the new track enters.
import { barLength, JOURNEY, PARTS } from '../music/journey';
import { TRACKS } from '../music/tracks';
import {
  enter,
  hasDrums,
  playingHalf,
  setSpace,
  setTrack,
} from './arrangement';
import { type Core, clearQueue, type Destination, type Mix } from './core';
import { after, enterDeck, leaveDeck, prune } from './decks';
import { drums } from './drums';
import { passStep } from './effects';
import { riser } from './noises';
import { fadeOut, leadIn, tempoOf, thinOut } from './recordings';
import { clamp, play } from './voices';

export const MIX_BARS = 8;
// The bar at which the kicks change over
export const SWAP = 2;
// How many bars of the new track's groove its drums have already played
const HEAD_START = 4;

// The farther apart the tempos, the longer the glide.
const glideFrom = (apart: number) => {
  if (apart < 0.012) {
    return MIX_BARS;
  }
  return apart < 0.035 ? 6 : 4;
};

export const startMix = (core: Core, to: Destination, t: number) => {
  const { mixer, recordings, st } = core;
  const next =
    to.deck === undefined ? TRACKS[to.track].bpm : tempoOf(recordings, to.deck);
  const lead =
    to.deck === undefined
      ? null
      : leadIn(recordings, to.deck, t, (480 / st.bpm) * 0.95);
  st.mix = {
    ...to,
    n: 0,
    beats: 0,
    from: st.bpm,
    next,
    over: glideFrom(Math.abs(next / st.bpm - 1)),
    drums: lead,
  };
  clearQueue(st);
  st.handOver = false;
  if (st.deck) {
    st.resume = after(core, st.deck.i);
  }
  if (lead) {
    prune(core);
  } else {
    mixer.pre.gain.setTargetAtTime(0.6, t, 0.01);
  }
};

export const endMix = ({ recordings, st }: Core, t: number, landed = false) => {
  const { mix } = st;
  if (mix?.drums) {
    if (landed && mix.drums.lingers && mix.deck !== undefined) {
      const track = recordings.tracks[mix.deck];
      mix.drums.linger(t, barLength(track, track.entry));
    } else {
      mix.drums.end(t);
    }
  }
  st.mix = null;
};

// Tempo at a beat of the transition
const mixBpm = ({ from, next, over }: Mix, beat: number) => {
  if (over >= MIX_BARS) {
    return from;
  }
  const x = clamp((beat - over * 4 + 1) / ((MIX_BARS - over) * 4 - 2), 0, 1);
  return from + (next - from) * x * x * (3 - 2 * x);
};

const land = (core: Core, mix: Mix, t: number) => {
  const { mixer, recordings, st } = core;
  endMix(core, t, mix.n === MIX_BARS);
  if (mix.deck !== undefined) {
    play(core, 'crash', t, { vol: 0.14, to: mixer.fx, rev: 0.2 });
    enterDeck(core, mix.deck, t, recordings.tracks[mix.deck].entry);
    return;
  }
  if (st.deck) {
    leaveDeck(core, t);
  }
  setTrack(core, mix.track, t);
  st.bpm = st.target;
  st.journey = JOURNEY.indexOf('groove');
  enter(core, 'groove', t);
  st.step = HEAD_START * 16;
};

const swapKicks = (core: Core, mix: Mix, t: number, bar: number) => {
  const { mixer, recordings, st } = core;
  if (st.deck) {
    thinOut(recordings, t, bar * 2);
  }
  mix.drums?.open(t);
  const rumble = mix.deck === undefined ? TRACKS[mix.track].rumble * 0.4 : 0;
  mixer.rumble.gain.setTargetAtTime(rumble, t, 0.02);
};

const leadUp = (core: Core, mix: Mix, t: number) => {
  let length = 0;
  for (let beat = mix.n * 4; beat < MIX_BARS * 4; beat += 1) {
    length += 60 / mixBpm(mix, beat);
  }
  riser(core, t, length, 0.1);
};

// Runs at every bar line of a transition; true means that the bar has been
// dealt with.
export const mixBar = (core: Core, mix: Mix, t: number) => {
  const { mixer, recordings, st } = core;
  mix.n += 1;
  const { n, over } = mix;
  const bar = 240 / st.bpm;
  if (n >= MIX_BARS) {
    land(core, mix, t);
    return true;
  }
  if (n === SWAP) {
    swapKicks(core, mix, t, bar);
  }
  if (st.deck && n === over - 2) {
    fadeOut(recordings, 'melody', t, { fade: bar * 1.98, echo: mixer.delayIn });
  }
  if (st.deck && n === over - 1) {
    fadeOut(recordings, 'bass', t, { fade: bar * 0.98 });
  }
  if (n === (over < MIX_BARS ? MIX_BARS - 2 : MIX_BARS - 1)) {
    leadUp(core, mix, t);
  }
  if (n === over) {
    if (st.deck) {
      leaveDeck(core, t);
    }
    st.section = 'mix';
    st.step = 0;
    st.bars = MIX_BARS - over;
  }
  return st.section === 'mix';
};

const passBeat = (core: Core, mix: Mix, t: number, length: number) => {
  const { listeners, st } = core;
  let now = length;
  if (st.section === 'mix') {
    st.bpm = mixBpm(mix, mix.beats);
    st.target = st.bpm;
    now = 15 / st.bpm;
    setSpace(core, t);
  }
  mix.drums?.speed(mix.drums.beat(mix.beats) / (now * 4), t);
  mix.beats += 1;
  if (mix.deck !== undefined) {
    listeners.onHit(t, 'kick');
  }
  return now;
};

const reportMix = (core: Core, mix: Mix, t: number, sixteenth: number) => {
  const { recordings, st } = core;
  const left = mix.n - MIX_BARS;
  const shown =
    mix.deck === undefined
      ? {
          deck: null,
          track: mix.track,
          at: PARTS.intro.bars + HEAD_START + left,
        }
      : {
          deck: mix.deck,
          track: st.track,
          at: recordings.tracks[mix.deck].entry + left,
        };
  passStep(core, t, {
    ...shown,
    section: st.section,
    journey: st.journey,
    bar: Math.floor(st.step / 16),
    bars: st.bars,
    sixteenth,
    bpm: st.bpm,
    barSeconds: 240 / st.bpm,
  });
};

// Runs at every sixteenth of a transition.
export const mixStep = (
  core: Core,
  mix: Mix,
  t: number,
  { s, length }: { readonly s: number; readonly length: number },
) => {
  const now = s % 4 === 0 ? passBeat(core, mix, t, length) : length;
  if (mix.track !== undefined) {
    // Without its fills, and without its kick until the kicks change over
    drums(core, {
      track: TRACKS[mix.track],
      number: mix.track,
      section: 'groove',
      bar: HEAD_START + mix.n,
      s,
      t,
      length: now,
      plain: true,
      tops: mix.n < SWAP,
    });
  }
  if (core.st.section === 'mix') {
    reportMix(core, mix, t, s);
  }
};

// The old synth track's drums, which leave in two steps
export const leavingDrums = (
  core: Core,
  mix: Mix,
  t: number,
  { bar, s, length }: { bar: number; s: number; length: number },
) => {
  const { st } = core;
  if (hasDrums(st.section) && mix.n < SWAP * 2) {
    drums(core, {
      track: playingHalf(core),
      number: st.track,
      section: st.section,
      bar,
      s,
      t,
      length,
      plain: true,
      tops: mix.n >= SWAP,
    });
  }
};
