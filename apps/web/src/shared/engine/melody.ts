import { isPart, PARTS } from '../music/journey';
import type { Chords, Layer, Melody, Section, SynthName } from '../music/types';
import type { Core } from './core';
import { at, loudness, type Moment, rowAt, swungBy } from './drums';
import { clamp, pad, tone } from './voices';

type PatternNote = {
  readonly n: number;
  readonly accent: boolean;
  readonly slide: boolean;
  // Sixteenths it is held, or 0 for the sound's usual length
  readonly steps: number;
};

const SPACES = /\s+/u;

const parseNote = (text: string): PatternNote | null =>
  text === '.'
    ? null
    : {
        n: Number.parseInt(text, 10),
        accent: text.includes('!'),
        slide: text.includes('~'),
        steps: Number(text.split(':')[1] ?? 0),
      };

const parsed = new Map<string, ReadonlyArray<PatternNote | null>>();
const notesOf = (row: string) => {
  const known = parsed.get(row);
  if (known) {
    return known;
  }
  const notes = row.trim().split(SPACES).map(parseNote);
  parsed.set(row, notes);
  return notes;
};

// Brightness of the synths: it rises through a section so nothing stands still.
const openness = ({ st }: Core, section: Section, bar: number) => {
  const x = clamp(bar / st.bars, 0, 1);
  switch (section) {
    case 'groove':
      return 0.2 + 0.35 * x;
    case 'break':
      return 0.15 + 0.35 * x;
    case 'build':
      return 0.3 + 0.7 * x;
    case 'drop':
      return 0.62 + 0.2 * x + 0.1 * Math.sin((bar / 8) * Math.PI * 2);
    case 'outro':
      return 0.3;
    case 'countdown':
      return 0.2 + 0.7 * x;
    default:
      return 0.2;
  }
};

const sounds = ({ track, section }: Moment, layer: Layer) => {
  const own = track.layers?.[section];
  const usual = isPart(section) ? PARTS[section].layers : ['pad'];
  return (own ?? usual).includes(layer);
};

const harmony = ({ bars = 1, ...pattern }: Chords, bar: number) =>
  at(pattern.chords, Math.floor(bar / bars));

const bass = (core: Core, moment: Moment, open: number) => {
  const { track, section, bar, s, t, length } = moment;
  const line = track.bass;
  const note = at(notesOf(at(line.rows, bar)), s);
  if (!note || (section === 'intro' && bar < 4)) {
    return;
  }
  const root = track.root + line.oct;
  let midi = root + note.n + (line.follow ? harmony(track.stab, bar)[0] : 0);
  if (line.follow && midi > root + 7) {
    midi -= 12;
  }
  tone(core, {
    sound: line.sound,
    midi,
    t: line.swing ? t + swungBy(moment) : t,
    to: core.mixer.layers.bass,
    dur: length * (note.steps || 0.8),
    from: note.slide ? root : undefined,
    vel: note.accent ? 0.95 : 0.72,
    open: 0.25 + open * 0.55,
  });
};

const VELOCITY: Partial<Record<SynthName, number>> = {
  acid: 0.75,
  hoover: 0.62,
  pluck: 0.75,
  organ: 0.85,
};

const lineRow = (core: Core, line: Melody, { section, bar }: Moment) => {
  if (line.order) {
    return rowAt(core, line, section, bar);
  }
  const rests =
    (section === 'groove' && bar < 4) ||
    (section === 'break' && bar >= 4 && bar < 6);
  if (rests) {
    return null;
  }
  const moves = section === 'drop' || section === 'groove';
  return at(line.rows, moves ? Math.floor(bar / 2) : 0);
};

const usualSteps = (sound: SynthName, slide: boolean) => {
  if (slide) {
    return 1.05;
  }
  return sound === 'hoover' ? 1.7 : 0.7;
};

const melody = (
  core: Core,
  line: Melody,
  moment: Moment,
  { open, to }: { readonly open: number; readonly to: AudioNode },
) => {
  const { track, bar, s, t, length } = moment;
  const row = lineRow(core, line, moment);
  const place = bar * 16 + s;
  const notes = row ? notesOf(row) : [];
  const note = notes[place % line.len];
  if (!note) {
    return;
  }
  const { sound, vel, pan, sweep = 0 } = line;
  const before = notes[(place - 1 + line.len) % line.len];
  const root = track.root + line.oct;
  const width = pan ?? (sound === 'pluck' ? 0.35 : 0);
  tone(core, {
    sound,
    midi: root + note.n,
    t: line.order ? t + swungBy(moment) : t,
    to,
    dur: length * (note.steps || usualSteps(sound, note.slide)),
    vel: (vel ?? VELOCITY[sound] ?? 0.7) * (note.accent ? 1.2 : 0.85),
    open: Math.max(0, open + sweep * Math.sin((place * Math.PI) / 32)),
    pan: width * Math.sin(place * 0.7),
    from: note.slide && before ? root + before.n : undefined,
  });
};

const chords = (core: Core, moment: Moment, open: number) => {
  const { track, section, bar, s, t, length } = moment;
  const { stab } = track;
  if (!stab.order && section === 'groove' && bar < 8) {
    return;
  }
  const vol = loudness(rowAt(core, stab, section, bar), s);
  if (!vol) {
    return;
  }
  for (const n of harmony(stab, bar)) {
    tone(core, {
      sound: stab.sound,
      midi: track.root + stab.oct + 12 + n,
      t,
      to: core.mixer.layers.stab,
      dur: length * (stab.steps ?? 1),
      vel: vol * (section === 'drop' ? 0.62 : 0.5),
      open: open * 0.95,
      send: section === 'break' ? 1.3 : 0.7,
    });
  }
};

const padChord = (core: Core, moment: Moment, open: number) => {
  const { track, section, bar, t, length } = moment;
  const counting = section === 'countdown';
  const part = (counting && track.countdown) || track.pad;
  const drop = section === 'drop';
  const silent =
    drop && part.drop && at([...part.drop], bar / part.bars) === '.';
  if (bar % part.bars || silent) {
    return;
  }
  const leads = counting || (section === 'build' && track.bridge);
  const last = leads && bar + part.bars === core.st.bars;
  const base = track.root + part.oct + (section === 'wait' ? 0 : 12);
  pad(
    core,
    harmony(part, bar).map((n) => base + n),
    t,
    {
      dur: length * 16 * part.bars - (last ? 1.15 : 0),
      open: drop ? 0.25 : open,
      vol: part.vol,
    },
  );
};

// Everything with a pitch
export const tonal = (core: Core, moment: Moment) => {
  const { track, section, bar, s } = moment;
  const { layers } = core.mixer;
  const open = openness(core, section, bar + s / 16);
  // The end of a phrase breathes before the next one.
  const breathes =
    section === 'drop' || (section === 'build' && Boolean(track.bridge));
  if (!(breathes && bar % 8 === 7 && s >= 12)) {
    if (sounds(moment, 'bass')) {
      bass(core, moment, open);
    }
    if (sounds(moment, 'seq')) {
      melody(core, track.seq, moment, { open, to: layers.seq });
    }
    if (track.hook?.order?.[section]) {
      melody(core, track.hook, moment, { open, to: layers.hook });
    }
    if (sounds(moment, 'stab')) {
      chords(core, moment, open);
    }
  }
  if (s === 0 && sounds(moment, 'pad')) {
    padChord(core, moment, open);
  }
};
