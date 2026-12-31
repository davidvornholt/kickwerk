// What the page shows. It follows the sound that is heard, while the engine is
// already ahead of it.
import { isRecording, type Playable } from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import type { Recording, Section } from '../../shared/music/types';

export const library: {
  // The recordings on this computer
  recordings: ReadonlyArray<Recording>;
  // The waveforms of the tracks
  readonly peaks: Map<Playable, Uint8Array>;
} = { recordings: [], peaks: new Map() };

export type View = {
  playing: boolean;
  track: number;
  deck: number | null;
  section: Section | null;
  bar: number;
  bars: number;
  sixteenth: number;
  // The bar within the whole track
  at: number;
  bpm: number;
  barSeconds: number;
  // The audio clock when the last sixteenth began, and now
  since: number;
  now: number;
  count: number | null;
  // When the last kick and the last midnight were heard
  kick: number;
  party: number;
};

export const view: View = {
  playing: false,
  track: 0,
  deck: null,
  section: null,
  bar: 0,
  bars: 8,
  sixteenth: 0,
  at: 0,
  bpm: TRACKS[0].bpm,
  barSeconds: 2,
  since: 0,
  now: 0,
  count: null,
  kick: 0,
  party: 0,
};

export const current = (): Playable =>
  view.deck === null ? TRACKS[view.track] : library.recordings[view.deck];

export const artistOf = (track: Playable) =>
  isRecording(track) ? track.artist : '';

// The bar now heard, with its fraction
export const position = () => {
  if (!view.playing) {
    return view.at;
  }
  const past = Math.max(
    0,
    Math.min(1 / 16, (view.now - view.since) / view.barSeconds),
  );
  return view.at + Math.min(1, view.sixteenth / 16 + past);
};

// One of the recordings or one of the own tracks
export type Choice = { readonly recorded: boolean; readonly i: number };

export const isShown = ({ recorded, i }: Choice) =>
  recorded ? view.deck === i : view.deck === null && view.track === i;
