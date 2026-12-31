import { TRACKS } from './tracks';
import type {
  Channel,
  Layer,
  Part,
  Recording,
  Section,
  Track,
  TrackSource,
} from './types';

export const LAYERS: ReadonlyArray<{
  readonly id: Layer;
  readonly name: string;
  readonly channel: Channel;
}> = [
  { id: 'kick', name: 'Kick', channel: 'drums' },
  { id: 'rumble', name: 'Rumble', channel: 'bass' },
  { id: 'bass', name: 'Bass', channel: 'bass' },
  { id: 'hats', name: 'Hi-Hats', channel: 'drums' },
  { id: 'perc', name: 'Percussion', channel: 'drums' },
  { id: 'brk', name: 'Breakbeat', channel: 'drums' },
  { id: 'seq', name: 'Synth-Linie', channel: 'melody' },
  { id: 'hook', name: 'Oberstimme', channel: 'melody' },
  { id: 'stab', name: 'Akkorde', channel: 'melody' },
  { id: 'pad', name: 'Flächen', channel: 'melody' },
];

// A value for each layer of the synths
export const perLayer = <Value>(
  value: (layer: (typeof LAYERS)[number]) => Value,
) =>
  Object.fromEntries(LAYERS.map((layer) => [layer.id, value(layer)])) as Record<
    Layer,
    Value
  >;

export const CHANNELS: ReadonlyArray<Channel> = ['drums', 'bass', 'melody'];

export const perChannel = <Value>(value: (channel: Channel) => Value) =>
  Object.fromEntries(CHANNELS.map((id) => [id, value(id)])) as Record<
    Channel,
    Value
  >;

export const PARTS: Record<
  Part,
  {
    readonly name: string;
    readonly bars: number;
    readonly layers: ReadonlyArray<Layer>;
  }
> = {
  intro: { name: 'Intro', bars: 8, layers: ['kick', 'bass', 'hats', 'perc'] },
  groove: {
    name: 'Groove',
    bars: 24,
    layers: ['kick', 'bass', 'hats', 'perc', 'brk', 'seq', 'stab'],
  },
  break: { name: 'Pause', bars: 8, layers: ['seq', 'stab', 'pad'] },
  build: { name: 'Aufbau', bars: 8, layers: ['seq', 'stab', 'pad'] },
  drop: {
    name: 'Drop',
    bars: 32,
    layers: ['kick', 'bass', 'hats', 'perc', 'brk', 'seq', 'stab', 'pad'],
  },
  outro: { name: 'Outro', bars: 8, layers: ['kick', 'bass', 'hats', 'perc'] },
};

export const isPart = (section: Section): section is Part => section in PARTS;

export const JOURNEY: ReadonlyArray<Part> = [
  'intro',
  'groove',
  'break',
  'build',
  'drop',
  'break',
  'build',
  'drop',
  'outro',
];
// Where the second half begins, with a longer break
export const HALF = 5;
const LONG_BREAK = 16;
export const barsOf = (place: number) =>
  place === HALF ? LONG_BREAK : PARTS[JOURNEY[place]].bars;

type Tree = { readonly [key: string]: unknown };
const isTree = (value: unknown): value is Tree =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Named parts are merged, lists are replaced.
const merge = (first: Tree, second: Tree): Tree => {
  const merged: Record<string, unknown> = { ...first };
  for (const [key, value] of Object.entries(second)) {
    const old = first[key];
    merged[key] = isTree(old) && isTree(value) ? merge(old, value) : value;
  }
  // The reprise belongs to the drop it was written for.
  const isOver = first.reprise && second.drop && !second.reprise;
  return isOver
    ? Object.fromEntries(
        Object.entries(merged).filter(([key]) => key !== 'reprise'),
      )
    : merged;
};

export type Halves = readonly [first: Track, second: Track];

const halvesOf = (source: TrackSource): Halves => {
  const { second, ...track } = source;
  return [track, second ? (merge(track, second) as Track) : track];
};

export const HALVES: ReadonlyArray<Halves> = TRACKS.map(halvesOf);

export const FIRST_BPM = TRACKS[0].bpm;

// The New Year track, which waits for midnight
export const NEW_YEAR = TRACKS.length - 1;

// The file with a track's waveforms, which the render page writes
export const waveFile = ({ name }: { readonly name: string }) =>
  `${name
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')}.peaks`;

export type Playable = Recording | TrackSource;

export const isRecording = (track: Playable): track is Recording =>
  'bars' in track;

export type Stretch = {
  readonly id: Part;
  readonly from: number;
  readonly to: number;
};

// Lists the parts with their first bar.
export const partsOf = (
  track: Playable,
): { readonly total: number; readonly parts: ReadonlyArray<Stretch> } => {
  if (isRecording(track)) {
    const total = track.bars.length - 1;
    return {
      total,
      parts: track.parts.map(([id, from], i) => ({
        id,
        from,
        to: track.parts[i + 1]?.[1] ?? total,
      })),
    };
  }
  let total = 0;
  const parts = JOURNEY.map((id, place) => {
    const from = total;
    total += barsOf(place);
    return { id, from, to: total };
  });
  return { total, parts };
};

const BEATS_PER_BAR = 4;
const SECONDS_PER_MINUTE = 60;
// Seconds in a bar at one beat a minute
export const BAR = BEATS_PER_BAR * SECONDS_PER_MINUTE;

// Seconds from the start of a track to a place in it
export const secondsAt = (track: Playable, bar: number) => {
  if (!isRecording(track)) {
    return (bar * BAR) / track.bpm;
  }
  const i = Math.max(0, Math.min(track.bars.length - 2, Math.floor(bar)));
  return track.bars[i] + (bar - i) * barLength(track, i);
};

export const barCount = (track: Recording) => track.bars.length - 1;
export const barLength = ({ bars }: Recording, bar: number) =>
  bars[bar + 1] - bars[bar];

// The tempo a recording's lead reaches
const LEAD_FROM = 4;
const LEAD_TO = 8;
export const leadTempo = ({ lead: { bars } }: Recording) =>
  ((LEAD_TO - LEAD_FROM) * BAR) / (bars[LEAD_TO] - bars[LEAD_FROM]);

// The part a bar belongs to is the last one that starts at or before it.
export const partAt = (track: Recording, bar: number) => {
  let part: Part = 'groove';
  let from = -1;
  for (const [id, start] of track.parts) {
    if (start <= bar && start > from) {
      part = id;
      from = start;
    }
  }
  return { part, from: Math.max(0, from) };
};

// The next occurrence after `bar`, or the first one in the track.
export const findPart = (track: Recording, part: Part, bar: number) => {
  const starts = track.parts
    .filter(([id]) => id === part)
    .map(([, start]) => start);
  return starts.find((start) => start > bar) ?? starts[0] ?? null;
};
