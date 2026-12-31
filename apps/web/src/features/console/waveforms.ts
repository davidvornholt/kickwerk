// What the .peaks files hold: 150 frames a second with a byte for each lane, a
// layer of the synths or one of eight bands cut from a recording's stems.
import { isRecording, LAYERS, type Playable } from '../../shared/music/journey';
import type { Channel, Layer, Track } from '../../shared/music/types';
import type { Paint } from './canvas';

export const FRAME_RATE = 150;

export type Lane = {
  readonly id: string;
  readonly name: string;
  readonly color: Paint;
  readonly channel: Channel | null;
  // Which byte of a frame
  readonly at: number;
  // Which layer it is, unless it is a band of a recording or the effects
  readonly layer: Layer | null;
};

const OWN: ReadonlyArray<Lane> = [
  ...LAYERS.map(({ id, name, channel }, at) => ({
    id,
    name,
    color: id,
    channel,
    at,
    layer: id,
  })),
  {
    id: 'fx',
    name: 'Effekte',
    color: 'fx',
    channel: null,
    at: LAYERS.length,
    layer: null,
  },
];

const BANDS: ReadonlyArray<
  readonly [id: string, name: string, color: Paint, channel: Channel]
> = [
  ['kick', 'Kick', 'kick', 'drums'],
  ['snare', 'Snare', 'perc', 'drums'],
  ['hats', 'Hi-Hats', 'hats', 'drums'],
  ['sub', 'Subbass', 'rumble', 'bass'],
  ['bass', 'Bass', 'bass', 'bass'],
  ['low', 'Synth tief', 'stab', 'melody'],
  ['mid', 'Synth Mitte', 'seq', 'melody'],
  ['high', 'Synth hoch', 'hook', 'melody'],
];
const RECORDED: ReadonlyArray<Lane> = BANDS.map(
  ([id, name, color, channel], at) => ({
    id,
    name,
    color,
    channel,
    at,
    layer: null,
  }),
);

const lanes = new WeakMap<Playable, ReadonlyArray<Lane>>();

type Halves = Pick<Track, 'brk' | 'hook'> & {
  readonly second?: { readonly brk?: unknown; readonly hook?: unknown };
};
const hasLayer = (track: Halves, layer: Layer | null) => {
  if (layer !== 'brk' && layer !== 'hook') {
    return true;
  }
  return Boolean(track[layer] || track.second?.[layer]);
};

// The lanes a track uses
export const lanesOf = (track: Playable) => {
  const known = lanes.get(track);
  if (known) {
    return known;
  }
  const used = isRecording(track)
    ? RECORDED
    : OWN.filter(({ layer }) => hasLayer(track, layer));
  lanes.set(track, used);
  return used;
};

// The bytes of a frame, also for lanes a track doesn't use
export const frameSize = (track: Playable) =>
  (isRecording(track) ? RECORDED : OWN).length;
