// Schedules one sixteenth after the other, a moment ahead of the sound.
import {
  BAR,
  barCount,
  barLength,
  barsOf,
  JOURNEY,
  partAt,
} from '../music/journey';
import { TRACKS } from '../music/tracks';
import {
  COUNT_SECONDS,
  enter,
  hasDrums,
  playingHalf,
  setCountTempo,
  setSpace,
} from './arrangement';
import { barLine } from './bar-line';
import { type Core, clearQueue, type Deck } from './core';
import { COUNT_STEPS, countdown, joinCount, midnightHit } from './countdown';
import { leaveDeck } from './decks';
import { bridge, drums, type Moment, roll } from './drums';
import { passStep } from './effects';
import { dropEnding } from './ending';
import { tonal } from './melody';
import { playBar } from './recordings';
import { endMix, leavingDrums, mixStep } from './transition';
import { clamp, play } from './voices';

const BAR_STEPS = 16;
// The countdown is waited for from this many seconds before midnight.
const WAIT_SECONDS = 92;

const seekDeck = (core: Core, deck: Deck, by: number, t: number) => {
  const { recordings, st } = core;
  const last = barCount(recordings.tracks[deck.i]) - 1;
  deck.bar = clamp(deck.bar + by, 0, last);
  deck.loop = deck.bar;
  deck.led = false;
  const into = st.step / BAR_STEPS;
  playBar(recordings, deck.i, deck.bar, { at: t, into });
};

// Moves to another place without leaving the beat.
const seek = (core: Core, by: number, t: number) => {
  const { st } = core;
  if (st.deck) {
    seekDeck(core, st.deck, by, t);
    return;
  }
  const sixteenth = st.step % BAR_STEPS;
  let bar = Math.floor(st.step / BAR_STEPS) + by;
  let place = st.journey;
  while (bar < 0 && place > 0) {
    place -= 1;
    bar += barsOf(place);
  }
  while (place < JOURNEY.length - 1 && bar >= barsOf(place)) {
    bar -= barsOf(place);
    place += 1;
  }
  bar = clamp(bar, 0, barsOf(place) - 1);
  if (place !== st.journey || JOURNEY[place] === 'build') {
    st.journey = place;
    enter(core, JOURNEY[place], t, Math.min(7.5, bar + sixteenth / BAR_STEPS));
  }
  st.handOver = JOURNEY[place] === 'outro';
  st.step = bar * BAR_STEPS + sixteenth;
};

const deckStep = (core: Core, deck: Deck, t: number) => {
  const { listeners, recordings, st } = core;
  const { i, bar } = deck;
  const track = recordings.tracks[i];
  const seconds = barLength(track, bar);
  const { part, from } = partAt(track, bar);
  const starts = track.parts.map(([, start]) => start);
  const end = Math.min(barCount(track), ...starts.filter((b) => b > bar));
  if (st.step === 0) {
    st.bpm = BAR / seconds;
    st.target = st.bpm;
    setSpace(core, t);
  }
  const sixteenth = st.step % BAR_STEPS;
  if (sixteenth % 4 === 0) {
    listeners.onHit(t, 'kick');
  }
  passStep(core, t, {
    track: st.track,
    deck: i,
    section: part,
    journey: st.journey,
    bar: bar - from,
    bars: end - from,
    sixteenth,
    at: bar,
    bpm: st.bpm,
    barSeconds: seconds,
  });
  const length = seconds / BAR_STEPS;
  if (st.mix) {
    mixStep(core, st.mix, t, { s: sixteenth, length });
  }
  st.next += length;
  st.step += 1;
};

const rhythm = (core: Core, moment: Moment) => {
  const { st, mixer } = core;
  const { section, bar, s, t } = moment;
  if (!st.mix) {
    bridge(core, moment);
    if (hasDrums(section)) {
      drums(core, moment);
    } else if (section === 'build') {
      roll(core, moment);
    }
  }
  if (section === 'countdown' && st.phase) {
    countdown(core, moment);
  }
  if (section === 'drop' && bar && bar % 8 === 0 && s === 0) {
    play(core, 'crash', t, { vol: 0.22, to: mixer.fx });
  }
};

const ownStep = (core: Core, t: number) => {
  const { st } = core;
  const s = st.step % BAR_STEPS;
  const bar = Math.floor(st.step / BAR_STEPS);
  const length = 15 / st.bpm;
  const moment = {
    track: playingHalf(core),
    number: st.track,
    section: st.section,
    bar,
    s,
    t,
    length,
  };
  if (st.mix) {
    leavingDrums(core, st.mix, t, moment);
  }
  if (st.section !== 'mix') {
    rhythm(core, moment);
    tonal(core, moment);
    passStep(core, t, {
      track: st.track,
      deck: null,
      section: st.section,
      journey: st.journey,
      bar,
      bars: st.bars,
      sixteenth: s,
      at: bar,
      bpm: st.bpm,
      barSeconds: BAR / st.bpm,
    });
  }
  if (st.mix) {
    mixStep(core, st.mix, t, { s, length });
  }
};

// The fastest change of the tempo in one sixteenth
const GLIDE = 0.12;

const glide = (core: Core) => {
  const { st } = core;
  if (st.phase || st.bpm === st.target) {
    return;
  }
  const apart = st.target - st.bpm;
  st.bpm =
    Math.abs(apart) < 0.05 ? st.target : st.bpm + clamp(apart, -GLIDE, GLIDE);
  if (st.step % 4 === 0) {
    setSpace(core, st.next);
  }
};

const advance = ({ st }: Core) => {
  const length = 15 / st.bpm;
  // Never step past the moment the countdown has to start.
  const left =
    st.phase === 'wait' && st.midnight !== null
      ? st.midnight - COUNT_SECONDS - st.next
      : length;
  st.next += length > left ? Math.max(1e-6, left) : length;
  st.step += 1;
};

const startWaiting = (core: Core) => {
  const { st } = core;
  // Nothing chosen may interrupt the countdown or the drop at midnight.
  st.phase = 'wait';
  clearQueue(st);
  dropEnding(core, st.next);
};

const startCounting = (core: Core, midnight: number) => {
  const { st } = core;
  st.phase = 'count';
  joinCount(core, midnight); // when armed late, elapsed hits stay out
  const joined = st.step;
  endMix(core, st.next);
  if (st.deck) {
    leaveDeck(core, st.next, 0.5);
  }
  setCountTempo(core, st.next);
  enter(core, 'countdown', st.next);
  st.step = joined;
};

const strikeMidnight = (core: Core, midnight: number) => {
  const { ctx, st } = core;
  st.phase = null;
  st.midnight = null;
  // Even after the page was blocked, the drop sounds.
  st.next = Math.max(midnight, ctx.currentTime + 0.02);
  st.bpm = TRACKS[st.track].bpm;
  st.target = st.bpm;
  st.auto = true;
  setSpace(core, st.next);
  st.journey = JOURNEY.lastIndexOf('drop');
  enter(core, 'drop', st.next);
  midnightHit(core, st.next);
};

// True when midnight has just struck, which leaves nothing for the bar line.
const passMidnight = (core: Core) => {
  const { st } = core;
  if (st.midnight === null) {
    return false;
  }
  const { midnight } = st;
  if (!st.phase && st.next >= midnight - WAIT_SECONDS) {
    startWaiting(core);
  }
  if (st.phase === 'wait' && st.next >= midnight - COUNT_SECONDS - 1e-6) {
    startCounting(core, midnight);
  }
  if (st.phase === 'count' && st.step >= COUNT_STEPS) {
    strikeMidnight(core, midnight);
    return true;
  }
  return false;
};

const passBarLine = (core: Core) => {
  const { st } = core;
  const due =
    st.step % BAR_STEPS === 0 &&
    (st.phase === 'wait' || (!st.phase && st.step > 0));
  if (due) {
    barLine(core, st.next);
  }
};

const passSeek = (core: Core) => {
  const { st } = core;
  if (st.seek === null) {
    return;
  }
  const by = st.seek;
  st.seek = null;
  if (!(st.phase || st.mix)) {
    seek(core, by, st.next);
  }
};

export const tick = (core: Core, until: number) => {
  const { st } = core;
  while (st.playing && st.next < until) {
    if (!passMidnight(core)) {
      passBarLine(core);
    }
    if (!st.playing) {
      return;
    }
    passSeek(core);
    if (st.deck) {
      deckStep(core, st.deck, st.next);
    } else {
      ownStep(core, st.next);
      glide(core);
      advance(core);
    }
  }
};
