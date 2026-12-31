import { JOURNEY } from '../music/journey';
import type {
  DrumName,
  Percussion,
  Rows,
  Section,
  Track,
} from '../music/types';
import type { Core } from './core';
import { play } from './voices';

// A sixteenth to be played
export type Moment = {
  // As its playing half has it, and its number, which decides on the kick
  readonly track: Track;
  readonly number: number;
  readonly section: Section;
  readonly bar: number;
  readonly s: number;
  readonly t: number;
  // Seconds a sixteenth lasts
  readonly length: number;
  // Without fills, for a transition
  readonly plain?: boolean;
  // Without kick and breakbeat
  readonly tops?: boolean;
};

export const at = <Value>(list: ReadonlyArray<Value>, i: number) =>
  list[i % list.length];

// Loudness from 0 to 1
export const loudness = (row: string | null | undefined, s: number) => {
  const digit = row?.[s] ?? '.';
  return digit === '.' ? 0 : Number(digit) / 9;
};

const LAST_DROP = JOURNEY.lastIndexOf('drop');
const LAST_THIRD = 16;
const THIRD = 8;

// Each digit selects one bar of a part. Dots leave space for the other parts.
export const rowAt = (
  { st }: Core,
  { rows, order }: Rows,
  section: Section,
  bar: number,
) => {
  const reprise = section === 'drop' && st.journey === LAST_DROP;
  const chosen = (reprise && order?.reprise) || order?.[section];
  if (!chosen) {
    return at(rows, bar);
  }
  // The last third of a groove repeats the second.
  const i = at(
    [...chosen],
    section === 'groove' && bar >= LAST_THIRD ? bar - THIRD : bar,
  );
  return i === '.' ? null : rows[Number(i)];
};

export const swungBy = ({ s, track, length }: Moment) =>
  s % 2 ? track.swing * length : 0;

const duck = ({ mixer }: Core, t: number, depth: number, length: number) => {
  for (const [param, to] of [
    [mixer.music.gain, depth],
    [mixer.rumbleDuck.gain, 0.03],
  ] as const) {
    param.setTargetAtTime(to, t, 0.004);
    param.setTargetAtTime(1, t + length * 0.3, length * 0.24);
  }
};

export const kickAt = (
  core: Core,
  t: number,
  { vol = 1, number = core.st.track } = {},
) => {
  const { kit, mixer, st, listeners } = core;
  const sound = kit.kicks[number];
  play(core, sound, t, { vol: 0.82 * vol, to: mixer.layers.kick });
  play(core, sound, t, { vol: 0.5 * vol, to: mixer.rumbleIn });
  duck(core, t, 0.28, 60 / st.bpm);
  listeners.onHit(t, 'kick');
};

// The end of a phrase: whether a fill plays there, which one, and whether it
// takes over the second half of the bar
type Phrase = {
  readonly last: boolean;
  readonly fill: number;
  readonly cut: boolean;
};

const phraseAt = ({ st }: Core, moment: Moment): Phrase => {
  const { track, section, bar, s, plain } = moment;
  const last = (bar % 8 === 7 && section !== 'intro') || bar === st.bars - 1;
  const fill =
    last && !(track.fills || plain)
      ? 1 + ((Math.floor(bar / 8) + st.track + st.pass) % 4)
      : 0;
  return { last, fill, cut: fill !== 0 && s >= 8 && fill !== 3 };
};

const brokenRow = (core: Core, { track, section, bar }: Moment) => {
  if (track.kicks) {
    return rowAt(core, track.kicks, section, bar);
  }
  const broken = section === 'groove' || (section === 'drop' && bar % 16 < 8);
  return broken ? track.brokenGroove : undefined;
};

const plainKick = (s: number, { fill, cut }: Phrase) =>
  cut ? fill === 1 && s === 8 : s % 4 === 0;

const kicks = (core: Core, moment: Moment, phrase: Phrase) => {
  const { track, number, s, t } = moment;
  const row = brokenRow(core, moment);
  if (!phrase.cut && (row || track.kicks)) {
    const vol = loudness(row, s);
    if (vol) {
      kickAt(core, t + (track.kicks ? swungBy(moment) : 0), { vol, number });
    }
  } else if (plainKick(s, phrase)) {
    kickAt(core, t, { number });
  }
  if (phrase.fill === 3 && s >= 12) {
    kickAt(core, t, { vol: 0.55 + (s - 12) * 0.12, number });
  }
};

const human = ({ random }: Core) => 0.88 + random() * 0.24;

const hats = (core: Core, moment: Moment, { cut }: Phrase) => {
  const { track, section, bar, s } = moment;
  const t = moment.t + swungBy(moment);
  const to = core.mixer.layers.hats;
  const intro = section === 'intro';
  const closed = loudness(at(track.hats.c, bar), s);
  if (closed && !(intro && bar < 2)) {
    play(core, s % 8 === 7 ? 'hatC2' : 'hatC', t, {
      vol: 0.3 * closed * human(core),
      to,
      pan: 0.15,
    });
  }
  if (cut) {
    return;
  }
  const open = loudness(at(track.hats.o, bar), s);
  if (open && !(intro && bar < 4)) {
    play(core, 'hatO', t, { vol: 0.3 * open, to, pan: -0.1 });
  }
  const ride = loudness(at(track.hats.r, bar), s);
  const riding =
    (section === 'drop' && bar >= 8) || (section === 'groove' && bar >= 12);
  if (ride && riding) {
    play(core, 'ride', t, { vol: 0.17 * ride * human(core), to, pan: 0.3 });
  }
};

const percussionLine = (
  core: Core,
  moment: Moment,
  [name, rows, pan]: Percussion,
) => {
  const { bar, s, t } = moment;
  const vol = loudness(typeof rows === 'string' ? rows : at(rows, bar), s);
  if (vol) {
    play(core, name, t + swungBy(moment), {
      vol: 0.34 * vol * human(core),
      to: core.mixer.layers.perc,
      pan,
      rev: 0.1,
      dly: name === 'rim' ? 0.12 : 0.04,
      rate: name === 'tom' && s > 10 ? 1.25 : 1,
    });
  }
};

const percussion = (core: Core, moment: Moment) => {
  const { track, section, bar, s, t } = moment;
  const to = core.mixer.layers.perc;
  const clap = loudness(at(track.clap, bar), s);
  if (clap && (section === 'groove' ? bar >= 4 : section === 'drop')) {
    play(core, 'clap', t, { vol: 0.31 * clap, to, rev: 0.12 });
  }
  if (section === 'intro' && bar < 4) {
    return;
  }
  for (const line of track.perc) {
    percussionLine(core, moment, line);
  }
};

// The track's own fill
const ownFill = (core: Core, moment: Moment) => {
  const { track, bar, s, t, plain } = moment;
  if (!track.fills || plain) {
    return;
  }
  const [name, row] = at(track.fills, Math.floor(bar / 8) + core.st.journey);
  const vol = loudness(row, s);
  if (vol) {
    play(core, name, t + swungBy(moment), {
      vol: 0.36 * vol,
      to: core.mixer.layers.perc,
      rate: 1.4 - (s - 8) * 0.075,
      rev: 0.25,
      dly: 0.17,
      pan: (s - 12) / 8,
    });
  }
};

// The fills that every track without its own ones shares
const sharedFill = (core: Core, { s, t }: Moment, fill: number) => {
  const to = core.mixer.layers.perc;
  if ((fill === 1 || fill === 4) && s >= 10) {
    play(core, 'snare', t, { vol: 0.2 + (s - 10) * 0.05, to, rev: 0.1 });
  }
  if (fill === 2 && s >= 8 && s % 2 === 0) {
    play(core, 'tom', t, {
      vol: 0.5,
      to,
      rate: 1.6 - (s - 8) * 0.1,
      pan: (s - 11) / 6,
      rev: 0.15,
    });
  }
  if (fill === 4 && s === 12) {
    play(core, 'clang', t, { vol: 0.3, to, rev: 0.4, dly: 0.4 });
  }
};

const BREAK_HITS: ReadonlyMap<string, readonly [DrumName, number]> = new Map([
  ['K', ['bkick', 0.55]],
  ['S', ['snare', 0.38]],
  ['s', ['ghost', 0.22]],
  ['h', ['hatC2', 0.22]],
]);

const breakbeat = (core: Core, moment: Moment, { cut, fill }: Phrase) => {
  const { track, section, bar, s, t, length } = moment;
  const plays = section === 'groove' || section === 'drop';
  if (!(track.brk && plays) || (cut && fill !== 1)) {
    return;
  }
  const letter = at(track.brk, bar)[s];
  const struck = BREAK_HITS.get(letter);
  if (struck) {
    const [name, vol] = struck;
    play(core, name, t + swungBy(moment), {
      vol: vol * human(core),
      to: core.mixer.layers.brk,
      rate: letter === 'S' ? 1.05 : 1,
      rev: 0.06,
    });
  }
  if (letter === 'S' && brokenRow(core, moment)) {
    duck(core, t, 0.55, length * 3);
  }
};

export const drums = (core: Core, moment: Moment) => {
  const phrase = phraseAt(core, moment);
  if (!moment.tops) {
    kicks(core, moment, phrase);
  }
  hats(core, moment, phrase);
  percussion(core, moment);
  if (phrase.last) {
    ownFill(core, moment);
  }
  sharedFill(core, moment, phrase.fill);
  if (!moment.tops) {
    breakbeat(core, moment, phrase);
  }
};

// The build's snare roll, or its kicks where the track asks for some bars of
// them
export const roll = (core: Core, { track, bar, s, t }: Moment) => {
  const total = core.st.bars;
  const left = total - bar;
  if (left > (track.roll ?? total)) {
    if (s % 4 === 0) {
      kickAt(core, t, { vol: 0.75 });
    }
    return;
  }
  if (track.bridge || (left === 1 && s >= 12)) {
    return;
  }
  const slow = left > 4 ? 4 : 2;
  const every = left > 2 ? slow : 1;
  const x = (bar + s / 16) / total;
  if (s % every === 0) {
    play(core, 'snare', t, {
      vol: 0.1 + 0.26 * x,
      to: core.mixer.layers.perc,
      rate: 0.95 + 0.25 * x,
      rev: 0.12,
    });
  }
  if (left > 4 && s % 4 === 0) {
    kickAt(core, t, { vol: 0.7 });
  }
};

export const bridge = (core: Core, moment: Moment) => {
  const { track, section, bar, s, t } = moment;
  if (!track.bridge?.order?.[section]) {
    return;
  }
  const vol = loudness(rowAt(core, track.bridge, section, bar), s);
  if (vol) {
    const build = section === 'build';
    play(core, track.bridge.sound, t + swungBy(moment), {
      vol: 0.32 * vol,
      to: core.mixer.layers.perc,
      rate: build ? 0.84 + (0.5 * (bar + s / 16)) / core.st.bars : 0.84,
      rev: 0.35,
      dly: build ? 0.08 : 0.26,
    });
  }
};
