// Which section of a synth track plays, and what marks its beginning.
import { barsOf, HALF, HALVES, isPart, NEW_YEAR } from '../music/journey';
import { TRACKS } from '../music/tracks';
import type { Section, Track } from '../music/types';
import type { Core } from './core';
import { applyMutes } from './levels';
import { settle } from './nodes';
import { calm, fall, riser } from './noises';
import { randomFrom } from './synthesis';
import { play } from './voices';

// The playing track as its first or its second half has it
export const playingHalf = ({ st }: Core) =>
  HALVES[st.track][st.journey >= HALF ? 1 : 0];

export const setSpace = (core: Core, t: number) => {
  const { mixer, st, echoBpm } = core;
  // Ignore small differences between measured bars. Switch taps while muted:
  // ramping the delay time would bend the pitch of everything in the buffer.
  const moving = st.deck || st.mix || st.bpm !== st.target;
  if (Math.abs(st.bpm - echoBpm) < (moving ? 1.5 : 0.5)) {
    return;
  }
  core.echoBpm = Math.round(st.bpm);
  const { gain } = mixer.delayOut;
  gain.cancelScheduledValues(t);
  gain.setValueAtTime(1, t);
  gain.linearRampToValueAtTime(0, t + 0.012);
  mixer.delay.delayTime.setValueAtTime(45 / core.echoBpm, t + 0.015);
  gain.setValueAtTime(0, t + 0.02);
  gain.linearRampToValueAtTime(1, t + 0.045);
};

export const setTrack = (core: Core, i: number, t: number) => {
  const { mutes, st } = core;
  st.track = i;
  mutes.clear();
  applyMutes(core);
  st.target = TRACKS[i].bpm;
  core.random = randomFrom(2027 + i * 31 + st.pass * 997);
  setSpace(core, t);
};

// The New Year track counts down at 120 bpm, where one second is exactly two
// beats.
export const COUNT_BPM = 120;
export const COUNT_BARS = 16;
export const COUNT_SECONDS = 32;

export const setCountTempo = (core: Core, t: number) => {
  const { st } = core;
  st.bpm = COUNT_BPM;
  if (st.track !== NEW_YEAR) {
    setTrack(core, NEW_YEAR, t);
  }
  st.target = COUNT_BPM;
  setSpace(core, t);
};

const LEVELS: Partial<Record<Section, number>> = {
  intro: 0.66,
  groove: 0.7,
  outro: 0.68,
};
const levelOf = (track: Track, section: Section) =>
  track.level?.[section] ?? LEVELS[section] ?? 0.8;

const barsIn = ({ st }: Core, section: Section, t: number) => {
  if (isPart(section)) {
    return barsOf(st.journey);
  }
  if (section === 'wait' && st.midnight !== null) {
    const left = st.midnight - COUNT_SECONDS - t;
    return Math.max(1, Math.ceil(left / 2 - 0.01));
  }
  return COUNT_BARS;
};

const BUILD_BARS = 8;

const startBuild = (core: Core, t: number, passed: number) => {
  const bar = 240 / core.st.bpm;
  const { frequency } = core.mixer.sweep;
  riser(core, t, bar * (BUILD_BARS - passed));
  frequency.setValueAtTime(20 * 13 ** (passed / BUILD_BARS), t);
  frequency.exponentialRampToValueAtTime(260, t + bar * (7.9 - passed));
};

const startCountdown = (core: Core, t: number) => {
  const { midnight } = core.st;
  if (midnight === null) {
    return;
  }
  const start = Math.max(t, midnight - 16);
  const duration = midnight - start - 0.45;
  if (duration > 0.1) {
    riser(core, start, duration);
  }
};

const marks: Partial<
  Record<Section, (core: Core, t: number, passed: number) => void>
> = {
  drop: (core, t) => {
    play(core, 'impact', t, { vol: 0.4, to: core.mixer.fx });
    play(core, 'crash', t, { vol: 0.34, to: core.mixer.fx, rev: 0.2 });
  },
  groove: (core, t) => play(core, 'crash', t, { vol: 0.22, to: core.mixer.fx }),
  break: (core, t) => {
    play(core, 'impact', t, { vol: 0.35, to: core.mixer.fx, rev: 0.4 });
    fall(core, t, 3);
  },
  build: startBuild,
  countdown: startCountdown,
};

export const hasDrums = (section: Section) =>
  ['intro', 'groove', 'drop', 'outro'].includes(section);

// `passed` counts the bars that are already over when a jump leads into the
// middle.
export const enter = (core: Core, section: Section, t: number, passed = 0) => {
  const { mixer, st } = core;
  calm(core, t);
  st.section = section;
  st.step = 0;
  st.bars = barsIn(core, section, t);
  const track = playingHalf(core);
  mixer.pre.gain.setTargetAtTime(levelOf(track, section), t, 0.004);
  settle(mixer.sweep.frequency, 10, t);
  mixer.rumble.gain.setTargetAtTime(
    hasDrums(section) ? track.rumble * 0.5 : 0,
    t,
    0.05,
  );
  marks[section]?.(core, t, passed);
};
